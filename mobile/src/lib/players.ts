// Everything the app knows about one player, put together from the weekly lineups (points and ESPN's
// projection for every week he was on a team in a league game), rosters, free agents, the draft and moves.
import type { StatLine } from '@/lib/player-stats';
import type { DraftPick, Player, Season, Transaction } from '@/lib/types';

export type LogRow = {
  week: number;
  final: boolean;
  key: string | null; // the matchup, if he was in a league game
  espnId: number | null; // whose team he was on
  started: boolean;
  slot: string;
  pts: number;
  proj: number; // 0 when ESPN had none
  opp?: string; // NFL opponent, "@DAL" on the road
  stats?: StatLine;
  status?: string;
  played: boolean; // had a game and wasn't out. A player who suited up and scored 0 counts.
};
export type PlayerInfo = { id: number; name: string; pos: string; nfl: string; log: LogRow[] };

// A bye, an "out", or an injury tag with no projection and no points means he didn't play.
export const didPlay = (p: Pick<Player, 'pts' | 'proj' | 'status'>) => p.status !== 'bye' && p.status !== 'out' && (p.proj > 0 || p.pts !== 0);

const logCache = new WeakMap<Season, Map<number, PlayerInfo>>();

export function playerLogs(season: Season): Map<number, PlayerInfo> {
  const hit = logCache.get(season);
  if (hit) return hit;
  const out = new Map<number, PlayerInfo>();
  for (const w of season.weeks)
    for (const m of w.matchups)
      for (const s of [m.home, m.away]) {
        if (!s) continue;
        const add = (p: Player, started: boolean) => {
          if (p.id == null) return;
          const x = out.get(p.id) ?? { id: p.id, name: p.name, pos: p.pos, nfl: p.nfl, log: [] };
          x.nfl = p.nfl || x.nfl;
          x.log.push({ week: w.week, final: m.final, key: m.key, espnId: s.espnId, started, slot: p.slot, pts: p.pts, proj: p.proj, status: p.status, played: didPlay(p) });
          out.set(p.id, x);
        };
        s.starters.forEach((p) => add(p, true));
        s.bench?.forEach((p) => add(p, false));
      }
  logCache.set(season, out);
  return out;
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export const spread = (xs: number[]) => {
  const m = mean(xs);
  return xs.length > 1 ? Math.sqrt(mean(xs.map((x) => (x - m) ** 2))) : 0;
};

export type Summary = {
  games: LogRow[]; // finished weeks he played, oldest first
  rated: LogRow[]; // the ones ESPN had a projection for
  avg: number;
  avgProj: number;
  over: LogRow[];
  under: LogRow[];
  overBy: number; // average margin in the weeks he beat it
  underBy: number; // average shortfall in the weeks he missed it
  diff: number; // average points minus projection
  sd: number;
  last3: number;
  best?: LogRow;
  worst?: LogRow;
};

export function summarize(log: LogRow[]): Summary {
  const games = log.filter((g) => g.final && g.played);
  const rated = games.filter((g) => g.proj > 0);
  const over = rated.filter((g) => g.pts > g.proj);
  const under = rated.filter((g) => g.pts < g.proj);
  const byPts = [...games].sort((a, b) => b.pts - a.pts);
  return {
    games,
    rated,
    avg: mean(games.map((g) => g.pts)),
    avgProj: mean(rated.map((g) => g.proj)),
    over,
    under,
    overBy: mean(over.map((g) => g.pts - g.proj)),
    underBy: mean(under.map((g) => g.proj - g.pts)),
    diff: mean(rated.map((g) => g.pts - g.proj)),
    sd: spread(games.map((g) => g.pts)),
    last3: mean(games.slice(-3).map((g) => g.pts)),
    best: byPts[0],
    worst: byPts.at(-1),
  };
}

// Rank at his position in season points, among every player the league's data covers: rosters, the 15
// most-owned free agents per position, and everyone drafted. Deep free agents aren't in it, so ranks
// are only given where that can't matter.
const RANK_LIMIT: Record<string, number> = { QB: 24, RB: 36, WR: 40, TE: 20, K: 15, 'D/ST': 15 };
const rankCache = new WeakMap<Season, Map<number, number>>();
export function posRank(season: Season, id: number): number | null {
  let ranks = rankCache.get(season);
  if (!ranks) {
    const all = new Map<number, { pos: string; pts: number }>();
    season.draft?.picks.forEach((p) => all.set(p.playerId, p));
    season.freeAgents?.forEach((p) => all.set(p.id, p));
    season.rosters?.forEach((r) => r.players.forEach((p) => all.set(p.id, p)));
    ranks = new Map();
    for (const pos of Object.keys(RANK_LIMIT)) {
      const list = [...all].filter(([, p]) => p.pos === pos).sort((a, b) => b[1].pts - a[1].pts);
      for (const [k, [pid, p]] of list.entries()) if (k < RANK_LIMIT[pos] && p.pts > 0) ranks.set(pid, k + 1);
    }
    rankCache.set(season, ranks);
  }
  return ranks.get(id) ?? null;
}

// The website's pages only know a player's name, plus his id when he has a headshot.
export function findPlayer(season: Season, name: string, id?: number | null): number | null {
  const all = [
    ...playerLogs(season).values(),
    ...(season.rosters?.flatMap((r) => r.players) ?? []),
    ...(season.draft?.picks.map((p) => ({ id: p.playerId, name: p.player })) ?? []),
    ...(season.transactions?.flatMap((t) => t.moves.map((m) => ({ id: m.player, name: m.name }))) ?? []),
  ];
  return (all.find((p) => p.id === id) ?? all.find((p) => p.name === name))?.id ?? null;
}

export type Profile = PlayerInfo & {
  owner: number | null; // ESPN team id
  freeAgent: boolean; // on the free agent list, or dropped and on nobody's team
  injury: string | null;
  total: number | null; // ESPN's season points: every game, on a team or not
  avg: number | null;
  gp: number | null;
  projWeek: number | null;
  projAvg: number | null;
  owned: number | null;
  rank: number | null;
  pick?: DraftPick;
  moves: { t: Transaction; action: string; from?: number; to?: number; since?: number }[]; // newest first
};

export function playerProfile(season: Season, id: number): Profile | null {
  const info = playerLogs(season).get(id);
  const roster = season.rosters?.find((r) => r.players.some((p) => p.id === id));
  const rp = roster?.players.find((p) => p.id === id);
  const fa = rp ? undefined : season.freeAgents?.find((p) => p.id === id);
  const pick = season.draft?.picks.find((p) => p.playerId === id);
  const moves = (season.transactions ?? [])
    .flatMap((t) => t.moves.filter((m) => m.player === id).map((m) => ({ t, m })))
    .sort((a, b) => b.t.date - a.t.date);
  const mv = moves[0]?.m;
  const who = rp ?? fa ?? info ?? (pick ? { name: pick.player, pos: pick.pos, nfl: pick.nfl } : mv);
  if (!who) return null;
  const season_ = rp ?? fa;
  return {
    id,
    name: who.name,
    pos: who.pos,
    nfl: who.nfl,
    log: info?.log ?? [],
    owner: roster?.espnId ?? null,
    freeAgent: !rp,
    injury: season_?.injury ?? null,
    total: season_?.pts ?? pick?.pts ?? null,
    avg: season_?.avg ?? null,
    gp: season_?.gp ?? null,
    projWeek: season_?.projWeek ?? null,
    projAvg: season_?.projAvg ?? null,
    owned: fa?.owned != null && fa.owned >= 0 ? fa.owned : null,
    rank: posRank(season, id),
    pick,
    moves: moves.map(({ t, m }) => ({
      t,
      action: m.action,
      from: m.action === 'trade' ? m.from : m.action === 'drop' ? m.team : undefined,
      to: m.action === 'trade' ? m.to : m.action === 'add' ? m.team : undefined,
      since: m.since,
    })),
  };
}
