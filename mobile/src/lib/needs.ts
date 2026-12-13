// Team needs: where each roster is weakest and who could fix it.
//
// It judges quality per player, not totals per position, so five running backs don't make a strong
// running back room. Steps:
//  1. Quality: each player's expected points per game, blending his season average, ESPN's
//     rest-of-season projection and his last three games (from the weekly lineups).
//  2. Two lineups per team, each the best one it can field. The lineup ignores where a manager
//     actually slotted players on ESPN: WR1 is simply the best receiver, FLEX the best RB/WR/TE left.
//      - Full strength: everyone except players on IR or suspended. Short injuries (out, doubtful)
//        and byes don't count against the rest of the season.
//      - This week: only players who can play now (healthy or questionable, not on bye).
//  3. Needs come from the full-strength lineup: each spot against the league average for that same
//     spot (your RB2 against every team's RB2), with the average also taken from full-strength
//     lineups so one team's injuries don't lower the bar for everyone.
//  4. Upgrades are measured on the full-strength lineup: free agents who'd improve it, and trades
//     where one of their players for one of yours makes both teams' lineups better.
//  5. This week's holes (a starter who's out, doubtful or on bye) are listed separately, with the
//     best free agent to fill each one just for this week.
import type { FreeAgent, Managers, RosterPlayer, Season, Team } from '@/lib/types';

export type Avail = 'ok' | 'questionable' | 'doubtful' | 'out' | 'ir' | 'suspended';

export function availability(injury: string | null | undefined): Avail {
  const s = (injury ?? '').toUpperCase();
  if (!s || s === 'ACTIVE' || s === 'NORMAL' || s === 'PROBABLE') return 'ok';
  if (s.startsWith('QUESTION')) return 'questionable';
  if (s.startsWith('DOUBT')) return 'doubtful';
  if (s.includes('RESERVE') || s === 'IR') return 'ir';
  if (s.startsWith('SUSP')) return 'suspended';
  return 'out';
}

export const AVAIL_LABEL: Record<Avail, string> = {
  ok: '',
  questionable: 'Questionable',
  doubtful: 'Doubtful',
  out: 'Out',
  ir: 'IR',
  suspended: 'Suspended',
};

export type Rated = {
  id: number;
  name: string;
  pos: string;
  nfl: string;
  avail: Avail;
  q: number; // expected points per game
  avg: number | null;
  proj: number | null;
  recent: number | null;
  games: number;
  byeThisWeek: boolean;
  owned?: number | null;
  team?: number; // ESPN team id, for rostered players
  slot?: string; // ESPN lineup slot, for rostered players (IR players don't use an active roster spot)
};

// Long-term unavailable: not counted at full strength.
export const longTermOut = (p: Rated) => p.avail === 'ir' || p.avail === 'suspended';
export const fullStrength = (p: Rated) => !longTermOut(p);
export const playsNow = (p: Rated) => (p.avail === 'ok' || p.avail === 'questionable') && !p.byeThisWeek;
// For pickups and trade pieces: healthy enough to help right away.
export const healthy = (p: Rated) => p.avail === 'ok' || p.avail === 'questionable';

type GameLog = Map<number, { week: number; pts: number }[]>;

// Every rostered player's weekly points, from the saved matchups (starters and bench).
function gameLogs(season: Season): GameLog {
  const log: GameLog = new Map();
  for (const w of season.weeks) {
    if (!w.final) continue;
    for (const m of w.matchups)
      for (const side of [m.home, m.away])
        for (const p of [...(side?.starters ?? []), ...(side?.bench ?? [])]) {
          if (p.id == null || p.slot === 'IR' || p.status === 'bye' || p.status === 'out') continue;
          const list = log.get(p.id) ?? [];
          if (!list.some((g) => g.week === w.week)) list.push({ week: w.week, pts: p.pts });
          log.set(p.id, list);
        }
  }
  return log;
}

// This week's byes, straight from the current week's matchups (ESPN marks each player's status).
function currentByes(season: Season): Set<number> {
  const w = season.weeks.find((x) => x.week === season.currentWeek);
  const ids = new Set<number>();
  for (const m of w?.matchups ?? [])
    for (const side of [m.home, m.away])
      for (const p of [...(side?.starters ?? []), ...(side?.bench ?? [])]) if (p.status === 'bye' && p.id != null) ids.add(p.id);
  return ids;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function rate(p: RosterPlayer | FreeAgent, log: GameLog, byes: Set<number>, team?: number): Rated {
  const games = (log.get(p.id) ?? []).sort((a, b) => a.week - b.week);
  const recent = games.length >= 2 ? mean(games.slice(-3).map((g) => g.pts)) : null;
  const avg = p.avg && p.avg > 0 ? p.avg : games.length ? mean(games.map((g) => g.pts)) : null;
  const proj = p.projAvg && p.projAvg > 0 ? p.projAvg : null;
  // Weighted blend of whatever we have: season 40%, projection 35%, last three games 25%.
  const parts: [number | null, number][] = [
    [avg, 0.4],
    [proj, 0.35],
    [recent, 0.25],
  ];
  const have = parts.filter(([v]) => v != null) as [number, number][];
  const wsum = have.reduce((a, [, w]) => a + w, 0);
  const q = wsum ? have.reduce((a, [v, w]) => a + v * w, 0) / wsum : 0;
  const avail = availability(p.injury);
  return {
    id: p.id,
    name: p.name,
    pos: p.pos,
    nfl: p.nfl,
    avail,
    q,
    avg,
    proj,
    recent,
    games: p.gp ?? games.length,
    // Rostered players: the matchup data says who's on bye. Free agents: the ESPN pull flags it.
    byeThisWeek: byes.has(p.id) || ('bye' in p && !!p.bye),
    owned: 'owned' in p ? p.owned : undefined,
    team,
    slot: 'slot' in p ? p.slot : undefined,
  };
}

export type SlotKey = string; // "QB1", "RB2", "FLEX1", "D/ST", "K"
export type LineupSpot = { slot: SlotKey; group: string; eligible: string[]; player: Rated | null };
export type Plan = { group: string; count: number; eligible: string[] }[];

const FLEX_POS = ['RB', 'WR', 'TE'];

function slotPlan(season: Season): Plan {
  const counts = new Map((season.settings?.slots ?? []).map((s) => [s.slot, s.count]));
  const n = (k: string, d: number) => counts.get(k) ?? d;
  return [
    { group: 'QB', count: n('QB', 1), eligible: ['QB'] },
    { group: 'RB', count: n('RB', 2), eligible: ['RB'] },
    { group: 'WR', count: n('WR', 2), eligible: ['WR'] },
    { group: 'TE', count: n('TE', 1), eligible: ['TE'] },
    { group: 'FLEX', count: n('FLEX', 1) || n('RB/WR/TE', 1), eligible: FLEX_POS },
    { group: 'D/ST', count: n('D/ST', 1), eligible: ['D/ST'] },
    { group: 'K', count: n('K', 1), eligible: ['K'] },
  ].filter((g) => g.count > 0);
}

// Best lineup from the players `can` allows: dedicated spots first, then FLEX from what's left.
export function bestLineup(players: Rated[], plan: Plan, can: (p: Rated) => boolean): { spots: LineupSpot[]; bench: Rated[] } {
  const pool = players.filter(can).sort((a, b) => b.q - a.q);
  const used = new Set<number>();
  const spots: LineupSpot[] = [];
  for (const g of plan) {
    for (let i = 0; i < g.count; i++) {
      const pick = pool.find((p) => !used.has(p.id) && g.eligible.includes(p.pos)) ?? null;
      if (pick) used.add(pick.id);
      const slot = g.count > 1 ? `${g.group}${i + 1}` : g.group === 'QB' || g.group === 'TE' ? `${g.group}1` : g.group;
      spots.push({ slot, group: g.group, eligible: g.eligible, player: pick });
    }
  }
  return { spots, bench: players.filter((p) => !used.has(p.id)) };
}

const total = (spots: LineupSpot[]) => spots.reduce((a, s) => a + (s.player?.q ?? 0), 0);
export const fullTotal = (players: Rated[], plan: Plan) => total(bestLineup(players, plan, fullStrength).spots);
export const nowTotal = (players: Rated[], plan: Plan) => total(bestLineup(players, plan, playsNow).spots);

export type TeamAnalysis = {
  team: Team;
  players: Rated[];
  spots: (LineupSpot & { leagueAvg: number; gap: number })[]; // full strength
  bench: Rated[]; // full strength
  now: LineupSpot[]; // this week
  longTerm: Rated[]; // IR and suspended
  groups: { group: string; gap: number; rank: number }[];
  total: number; // full-strength expected points per game
  totalRank: number;
  nowTotal: number;
};

export type Upgrade = {
  player: Rated;
  gain: number; // how much your best lineup's expected points per game go up
  from: 'waivers' | 'trade';
  owner?: Team;
  offer?: { player: Rated; theirGain: number } | null; // for trades: the player you'd send, and how much it helps them
};

export type Need = {
  spot: TeamAnalysis['spots'][number];
  thin: boolean; // no healthy backup at this position
  waivers: Upgrade[];
  trades: Upgrade[];
};

export type Hole = {
  slot: SlotKey;
  starter: Rated; // who'd start at full strength
  reason: string; // Out, Doubtful, Bye
  loss: number; // this week's lineup vs full strength, for this spot's share
  pickups: Upgrade[]; // free agents who'd help this week only
};

export type LeagueNeeds = {
  plan: Plan;
  ready: boolean; // false until the rosters carry per-game numbers or weekly logs
  hasFreeAgents: boolean;
  teams: TeamAnalysis[];
  freeAgents: Rated[];
};

export function analyzeLeague(season: Season | null): LeagueNeeds {
  if (!season?.rosters?.length) return { plan: [], ready: false, hasFreeAgents: false, teams: [], freeAgents: [] };
  const log = gameLogs(season);
  const byes = season.seasonOver ? new Set<number>() : currentByes(season);
  const plan = slotPlan(season);
  const rated = new Map(season.rosters.map((r) => [r.espnId, r.players.map((p) => rate(p, log, byes, r.espnId))]));

  const built = season.teams.map((team) => {
    const players = rated.get(team.espnId) ?? [];
    const full = bestLineup(players, plan, fullStrength);
    const now = bestLineup(players, plan, playsNow);
    return { team, players, full, now };
  });

  // League average for each spot, from full-strength lineups (every team's RB2, FLEX1...).
  const slotAvg = new Map<string, number>();
  for (const s of built[0]?.full.spots ?? []) {
    slotAvg.set(s.slot, mean(built.map((b) => b.full.spots.find((x) => x.slot === s.slot)?.player?.q ?? 0)) ?? 0);
  }

  const teams: TeamAnalysis[] = built.map((b) => {
    const spots = b.full.spots.map((s) => {
      const leagueAvg = slotAvg.get(s.slot) ?? 0;
      return { ...s, leagueAvg, gap: (s.player?.q ?? 0) - leagueAvg };
    });
    return {
      team: b.team,
      players: b.players,
      spots,
      bench: b.full.bench,
      now: b.now.spots,
      longTerm: b.players.filter(longTermOut),
      groups: [],
      total: total(spots),
      totalRank: 0,
      nowTotal: total(b.now.spots),
    };
  });

  // Rank each position group (and the whole lineup) across the league; 1 is the best.
  const groupNames = [...new Set(teams[0]?.spots.map((s) => s.group) ?? [])];
  const groupGap = (t: TeamAnalysis, g: string) => t.spots.filter((s) => s.group === g).reduce((a, s) => a + s.gap, 0);
  for (const t of teams) {
    t.groups = groupNames.map((g) => ({
      group: g,
      gap: groupGap(t, g),
      rank: 1 + teams.filter((o) => groupGap(o, g) > groupGap(t, g) + 1e-9).length,
    }));
    t.totalRank = 1 + teams.filter((o) => o.total > t.total + 1e-9).length;
  }

  const freeAgents = (season.freeAgents ?? []).map((p) => rate(p, log, byes));
  const ready = season.rosters.some((r) => r.players.some((p) => p.avg != null)) || log.size > 0;
  return { plan, ready, hasFreeAgents: freeAgents.length > 0, teams, freeAgents };
}

// The biggest full-strength shortfalls for one team, with ways to fix each. Every upgrade is
// measured by how much the team's whole best lineup improves, so a new back who bumps your RB2
// into the FLEX counts that too, and a trade counts the player you give up.
export function teamNeeds(league: LeagueNeeds, espnId: number, max = 3): Need[] {
  const me = league.teams.find((t) => t.team.espnId === espnId);
  if (!me) return [];
  const base = me.total;
  const weakest = [...me.spots].filter((s) => s.gap < -0.5 || !s.player).sort((a, b) => a.gap - b.gap).slice(0, max);

  return weakest.map((spot) => {
    const backups = me.bench.filter((p) => healthy(p) && spot.eligible.includes(p.pos));
    const waivers: Upgrade[] = league.freeAgents
      .filter((p) => healthy(p) && spot.eligible.includes(p.pos))
      .map((p) => ({ player: p, gain: fullTotal([...me.players, p], league.plan) - base, from: 'waivers' as const }))
      .filter((u) => u.gain > 0.5)
      .sort((a, b) => b.gain - a.gain)
      .slice(0, 3);

    // Win-win swaps: one of their players who fits this spot for one of yours, kept only when
    // both teams' full-strength lineups get better. Kickers and defenses are left out (they're
    // streamed off waivers), and so is anyone hurt right now.
    const tradable = (x: Rated) => healthy(x) && x.pos !== 'K' && x.pos !== 'D/ST';
    const trades: Upgrade[] = [];
    if (spot.eligible.some((pos) => pos !== 'K' && pos !== 'D/ST')) {
      for (const other of league.teams) {
        if (other.team.espnId === espnId) continue;
        for (const p of other.players) {
          if (!tradable(p) || !spot.eligible.includes(p.pos)) continue;
          let best: Upgrade | null = null;
          for (const give of me.players) {
            if (!tradable(give) || give.pos === p.pos) continue;
            const gain = fullTotal([...me.players.filter((x) => x.id !== give.id), p], league.plan) - base;
            if (gain <= 1) continue;
            const theirGain = fullTotal([...other.players.filter((x) => x.id !== p.id), give], league.plan) - other.total;
            if (theirGain <= 0.3) continue;
            // Prefer the deal that's best for both: rank by the smaller of the two gains.
            if (!best || Math.min(gain, theirGain) > Math.min(best.gain, best.offer!.theirGain))
              best = { player: p, gain, from: 'trade', owner: other.team, offer: { player: give, theirGain } };
          }
          if (best) trades.push(best);
        }
      }
    }
    trades.sort((a, b) => Math.min(b.gain, b.offer!.theirGain) - Math.min(a.gain, a.offer!.theirGain));
    return { spot, thin: backups.length === 0, waivers, trades: trades.slice(0, 3) };
  });
}

// This week's holes: full-strength starters who can't play this week (out, doubtful, bye), and
// free agents who'd help just for this week (measured on this week's lineup).
export function thisWeekHoles(league: LeagueNeeds, espnId: number): { holes: Hole[]; drop: number } {
  const me = league.teams.find((t) => t.team.espnId === espnId);
  if (!me) return { holes: [], drop: 0 };
  const missing = me.spots.filter((s) => s.player && !playsNow(s.player));
  const holes = missing.map((s) => {
    const p = s.player!;
    const pickups = league.freeAgents
      .filter((f) => playsNow(f) && s.eligible.includes(f.pos))
      .map((f) => ({ player: f, gain: nowTotal([...me.players, f], league.plan) - me.nowTotal, from: 'waivers' as const }))
      .filter((u) => u.gain > 0.5)
      .sort((a, b) => b.gain - a.gain)
      .slice(0, 2);
    return { slot: s.slot, starter: p, reason: p.byeThisWeek ? 'Bye' : AVAIL_LABEL[p.avail], loss: p.q, pickups };
  });
  return { holes, drop: me.total - me.nowTotal };
}

export const ownerName = (managers: Managers, t: Team) => (t.manager && managers[t.manager]?.name) || t.owner;
