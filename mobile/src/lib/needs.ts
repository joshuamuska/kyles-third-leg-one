// Team needs: where each roster is weakest and who could fix it.
//
// It judges quality per player, not totals per position, so five running backs don't make a strong
// running back room. Steps:
//  1. Quality: each player's expected points per game, blending his season average, ESPN's
//     rest-of-season projection and his last three games (from the weekly lineups).
//  2. Availability: players who are out, on IR, suspended or doubtful can't fill a lineup spot;
//     questionable players can, with a flag; a bye this week is flagged but doesn't count against
//     the rest of the season.
//  3. Each team's best available lineup (QB, RB, WR, TE, FLEX, D/ST, K from the league settings).
//  4. Every lineup spot is compared with the league average for that same spot (your RB2 against
//     every team's RB2), and position groups are ranked across the league.
//  5. The biggest shortfalls are the needs. Upgrades: free agents who improve your best lineup, and
//     trades where one of their players for one of yours makes both teams' best lineups better.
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

const canStart = (a: Avail) => a === 'ok' || a === 'questionable';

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
};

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

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function rate(p: RosterPlayer | FreeAgent, log: GameLog, team?: number): Rated {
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
    byeThisWeek: ('bye' in p && !!p.bye) || (avail === 'ok' && p.projWeek === 0),
    owned: 'owned' in p ? p.owned : undefined,
    team,
  };
}

export type SlotKey = string; // "QB1", "RB2", "FLEX1", "D/ST", "K"
export type LineupSpot = { slot: SlotKey; group: string; eligible: string[]; player: Rated | null };

const FLEX_POS = ['RB', 'WR', 'TE'];

function slotPlan(season: Season): { group: string; count: number; eligible: string[] }[] {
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

// Best lineup from players who can play: dedicated spots first, then FLEX from what's left.
function bestLineup(players: Rated[], plan: ReturnType<typeof slotPlan>): { spots: LineupSpot[]; bench: Rated[] } {
  const pool = players.filter((p) => canStart(p.avail)).sort((a, b) => b.q - a.q);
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

export type TeamAnalysis = {
  team: Team;
  players: Rated[];
  spots: (LineupSpot & { leagueAvg: number; gap: number })[];
  bench: Rated[];
  unavailable: Rated[]; // out, IR, suspended, doubtful
  groups: { group: string; gap: number; rank: number }[];
  total: number; // expected points per game from the best lineup
  totalRank: number;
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

export type LeagueNeeds = {
  plan: ReturnType<typeof slotPlan>;
  ready: boolean; // false until the rosters carry per-game numbers or weekly logs
  hasFreeAgents: boolean;
  teams: TeamAnalysis[];
  freeAgents: Rated[];
};

export function analyzeLeague(season: Season | null): LeagueNeeds {
  if (!season?.rosters?.length) return { plan: [], ready: false, hasFreeAgents: false, teams: [], freeAgents: [] };
  const log = gameLogs(season);
  const plan = slotPlan(season);
  const rated = new Map(season.rosters.map((r) => [r.espnId, r.players.map((p) => rate(p, log, r.espnId))]));

  const built = season.teams.map((team) => {
    const players = rated.get(team.espnId) ?? [];
    const { spots, bench } = bestLineup(players, plan);
    return { team, players, spots, bench, unavailable: players.filter((p) => !canStart(p.avail)) };
  });

  // League average for each lineup spot (every team's RB2, every team's FLEX1...).
  const slotAvg = new Map<string, number>();
  for (const s of built[0]?.spots ?? []) {
    const qs = built.map((b) => b.spots.find((x) => x.slot === s.slot)?.player?.q ?? 0);
    slotAvg.set(s.slot, mean(qs) ?? 0);
  }

  const teams: TeamAnalysis[] = built.map((b) => {
    const spots = b.spots.map((s) => {
      const leagueAvg = slotAvg.get(s.slot) ?? 0;
      return { ...s, leagueAvg, gap: (s.player?.q ?? 0) - leagueAvg };
    });
    return {
      team: b.team,
      players: b.players,
      spots,
      bench: b.bench,
      unavailable: b.unavailable,
      groups: [],
      total: spots.reduce((a, s) => a + (s.player?.q ?? 0), 0),
      totalRank: 0,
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

  const freeAgents = (season.freeAgents ?? []).map((p) => rate(p, log));
  const ready = season.rosters.some((r) => r.players.some((p) => p.avg != null)) || log.size > 0;
  return { plan, ready, hasFreeAgents: freeAgents.length > 0, teams, freeAgents };
}

const lineupTotal = (players: Rated[], plan: LeagueNeeds['plan']) =>
  bestLineup(players, plan).spots.reduce((a, s) => a + (s.player?.q ?? 0), 0);

// The biggest shortfalls for one team, with ways to fix each. Every upgrade is measured by how
// much the team's whole best lineup improves, so a new back who bumps your RB2 into the FLEX
// counts that too, and a trade counts the player you give up.
export function teamNeeds(league: LeagueNeeds, espnId: number, max = 3): Need[] {
  const me = league.teams.find((t) => t.team.espnId === espnId);
  if (!me) return [];
  const base = me.total;
  const weakest = [...me.spots].filter((s) => s.gap < -0.5 || !s.player).sort((a, b) => a.gap - b.gap).slice(0, max);

  return weakest.map((spot) => {
    const backups = me.bench.filter((p) => canStart(p.avail) && spot.eligible.includes(p.pos));
    const waivers: Upgrade[] = league.freeAgents
      .filter((p) => canStart(p.avail) && spot.eligible.includes(p.pos))
      .map((p) => ({ player: p, gain: lineupTotal([...me.players, p], league.plan) - base, from: 'waivers' as const }))
      .filter((u) => u.gain > 0.5)
      .sort((a, b) => b.gain - a.gain)
      .slice(0, 3);

    // Win-win swaps: one of their players who fits this spot for one of yours, kept only when
    // both teams' best lineups get better. Their starters count too; plenty of fair trades are
    // a starter for a starter at a position the other team has to spare.
    const trades: Upgrade[] = [];
    // Kickers and defenses get streamed off waivers, so they're never part of a trade idea.
    const tradable = (x: Rated) => canStart(x.avail) && x.pos !== 'K' && x.pos !== 'D/ST';
    for (const other of league.teams) {
      if (!spot.eligible.some((pos) => pos !== 'K' && pos !== 'D/ST')) break;
      if (other.team.espnId === espnId) continue;
      const theirBase = other.total;
      for (const p of other.players) {
        if (!tradable(p) || !spot.eligible.includes(p.pos)) continue;
        let best: Upgrade | null = null;
        for (const give of me.players) {
          if (!tradable(give) || give.pos === p.pos) continue;
          const gain = lineupTotal([...me.players.filter((x) => x.id !== give.id), p], league.plan) - base;
          if (gain <= 1) continue;
          const theirGain = lineupTotal([...other.players.filter((x) => x.id !== p.id), give], league.plan) - theirBase;
          if (theirGain <= 0.3) continue;
          // Prefer the deal that's best for both: rank by the smaller of the two gains.
          if (!best || Math.min(gain, theirGain) > Math.min(best.gain, best.offer!.theirGain))
            best = { player: p, gain, from: 'trade', owner: other.team, offer: { player: give, theirGain } };
        }
        if (best) trades.push(best);
      }
    }
    trades.sort((a, b) => Math.min(b.gain, b.offer!.theirGain) - Math.min(a.gain, a.offer!.theirGain));
    return { spot, thin: backups.length === 0, waivers, trades: trades.slice(0, 3) };
  });
}

export const ownerName = (managers: Managers, t: Team) => (t.manager && managers[t.manager]?.name) || t.owner;
