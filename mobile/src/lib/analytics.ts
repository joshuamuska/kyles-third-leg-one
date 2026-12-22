// The numbers behind the Analytics page. Finished weeks only.
import { mean, playerLogs, posRank, spread, summarize, type PlayerInfo, type Summary } from '@/lib/players';
import type { Player, Season, Side, Team } from '@/lib/types';

const FLEX: Record<string, string[]> = { 'RB/WR/TE': ['RB', 'WR', 'TE'], FLEX: ['RB', 'WR', 'TE'], 'RB/WR': ['RB', 'WR'], 'WR/TE': ['WR', 'TE'], OP: ['QB', 'RB', 'WR', 'TE'] };
const fits = (slot: string) => FLEX[slot] ?? [slot];

// The most a team could have scored that week with its starting slots, the same way the weekly awards
// work it out: narrow slots first, best player left, nobody from IR.
export function bestLineup(s: Side): number {
  const pool: Player[] = [...s.starters, ...(s.bench ?? [])].filter((p) => p.slot !== 'IR').sort((a, b) => b.pts - a.pts);
  let total = 0;
  for (const slot of s.starters.map((p) => p.slot).sort((a, b) => fits(a).length - fits(b).length)) {
    const i = pool.findIndex((p) => fits(slot).includes(p.pos));
    if (i >= 0) total += pool.splice(i, 1)[0].pts;
  }
  return total;
}

export const POSITIONS = ['QB', 'RB', 'WR', 'TE', 'K', 'D/ST'] as const;

export type TeamStats = {
  team: Team;
  scores: (number | null)[]; // by week, null when there was no game (a playoff bye)
  keys: (string | null)[];
  total: number[]; // running total minus the league average, regular season
  wins: number;
  expected: number; // wins against an average schedule
  avg: number;
  low: number;
  high: number;
  sd: number;
  proj: number; // average points over or under projection
  beat: number; // weeks over projection
  games: number;
  best: number; // best possible points
  actual: number;
  left: number; // points a week left on the bench
  byPos: Record<string, number>; // starter points a game by position
  source: { draft: number; pickup: number; trade: number }; // where starter points came from
};

export type ProjStats = { pos: string; games: number; beat: number; diff: number; miss: number };
export type Ranked = PlayerInfo & { s: Summary; rank: number | null; owner: number | null };

export type Analytics = {
  weeks: number[]; // finished weeks
  regular: number[]; // finished regular-season weeks
  teams: TeamStats[];
  posAvg: Record<string, number>; // league average of byPos
  proj: ProjStats[];
  favorites: { won: number; games: number }; // how often the projected winner won
  players: Ranked[]; // everyone with at least MIN_GAMES
};
export const MIN_GAMES = 6;

const cache = new WeakMap<Season, Analytics>();

export function analytics(season: Season): Analytics {
  const hit = cache.get(season);
  if (hit) return hit;
  const done = season.weeks.filter((w) => w.final);
  const reg = done.filter((w) => w.week <= season.regularSeasonWeeks);
  const drafted = new Set((season.draft?.picks ?? []).map((p) => `${p.playerId}-${p.espnId}`));
  const traded = new Set(
    (season.transactions ?? []).flatMap((t) => t.moves.filter((m) => m.action === 'trade' && m.to).map((m) => `${m.player}-${m.to}`)),
  );
  const favorites = { won: 0, games: 0 };
  for (const w of done)
    for (const m of w.matchups) {
      if (!m.away) continue;
      const pr = (s: Side) => s.starters.reduce((a, p) => a + (p.proj || 0), 0);
      const d = pr(m.home) - pr(m.away);
      const r = m.home.score - m.away.score;
      if (!d || !r) continue;
      favorites.games++;
      if (d > 0 === r > 0) favorites.won++;
    }

  const teams = season.teams.map((team): TeamStats => {
    const find = (w: Season['weeks'][number]) => {
      for (const m of w.matchups) for (const s of [m.home, m.away]) if (s?.espnId === team.espnId) return { m, s };
      return null;
    };
    const rows = done.map(find);
    const sides = rows.flatMap((r) => (r ? [r.s] : []));
    const byPos: Record<string, number> = {};
    const source = { draft: 0, pickup: 0, trade: 0 };
    for (const s of sides)
      for (const p of s.starters) {
        byPos[p.pos] = (byPos[p.pos] ?? 0) + p.pts;
        const k = `${p.id}-${team.espnId}`;
        source[drafted.has(k) ? 'draft' : traded.has(k) ? 'trade' : 'pickup'] += p.pts;
      }
    for (const k of Object.keys(byPos)) byPos[k] /= sides.length || 1;
    const diffs = sides.map((s) => s.score - s.starters.reduce((a, p) => a + (p.proj || 0), 0));
    const actual = sides.reduce((a, s) => a + s.score, 0);
    const best = sides.reduce((a, s) => a + bestLineup(s), 0);
    const scores = sides.map((s) => s.score);
    // Each week, the share of the other teams this score would have beaten.
    let expected = 0;
    let run = 0;
    const total: number[] = [];
    for (const w of reg) {
      const all = w.matchups.flatMap((m) => [m.home, m.away]).filter((s): s is Side => !!s);
      const mine = all.find((s) => s.espnId === team.espnId);
      if (mine) {
        const others = all.filter((s) => s !== mine);
        expected += mean(others.map((o) => (mine.score > o.score ? 1 : mine.score === o.score ? 0.5 : 0)));
        run += mine.score - mean(all.map((s) => s.score));
      }
      total.push(run);
    }
    return {
      team,
      scores: rows.map((r) => r?.s.score ?? null),
      keys: rows.map((r) => r?.m.key ?? null),
      total,
      wins: team.w + team.t / 2,
      expected,
      avg: mean(scores),
      low: scores.length ? Math.min(...scores) : 0,
      high: scores.length ? Math.max(...scores) : 0,
      sd: spread(scores),
      proj: mean(diffs),
      beat: diffs.filter((d) => d > 0).length,
      games: sides.length,
      best,
      actual,
      left: sides.length ? (best - actual) / sides.length : 0,
      byPos,
      source,
    };
  });

  const owner = new Map<number, number>();
  season.rosters?.forEach((r) => r.players.forEach((p) => owner.set(p.id, r.espnId)));
  const everyone = [...playerLogs(season).values()].map((p) => ({ ...p, s: summarize(p.log), rank: posRank(season, p.id), owner: owner.get(p.id) ?? null }));
  const proj = POSITIONS.map((pos): ProjStats => {
    const g = everyone.filter((p) => p.pos === pos).flatMap((p) => p.s.games);
    return {
      pos,
      games: g.length,
      beat: g.filter((x) => x.pts > x.proj).length,
      diff: mean(g.map((x) => x.pts - x.proj)),
      miss: mean(g.map((x) => Math.abs(x.pts - x.proj))),
    };
  }).filter((p) => p.games);

  const out: Analytics = {
    weeks: done.map((w) => w.week),
    regular: reg.map((w) => w.week),
    teams,
    posAvg: Object.fromEntries(POSITIONS.map((p) => [p, mean(teams.map((t) => t.byPos[p] ?? 0))])),
    proj,
    favorites,
    players: everyone.filter((p) => p.s.games.length >= MIN_GAMES),
  };
  cache.set(season, out);
  return out;
}
