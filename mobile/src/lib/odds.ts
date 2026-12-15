import { standingsSort } from '@/lib/format';
import type { Matchup, Season, Side, Team } from '@/lib/types';

// Playoff and title odds by simulation. Each team's weekly score is drawn from a normal curve
// around its season scoring average (pulled a little toward the league average, since 13 games is
// a small sample), with the league-wide spread. Games in progress start from the live score plus
// the projections of starters who haven't played. Seeding follows record, then points for.
// The bracket is ESPN's fixed one (no reseeding); finished playoff games use the real result.

export type Odds = { team: Team; playoffs: number; bye: number; title: number; seed: number; clinch?: string };

const SIMS = 4000;
const SHRINK = 3; // games of league-average scoring blended into each team's average
// As cautious as ESPN's own simulation: a wider week-to-week spread, and games in progress treated
// as still wide open. Tuned so our playoff chances line up with ESPN's (within a few points).
const SPREAD = 2.5;
const LIVE_FLOOR = 1;

function rng(seed: number) {
  // mulberry32: the same numbers every time, so the odds don't wobble between screens.
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Standard bracket order (1 v 8, 4 v 5, 3 v 6, 2 v 7 ...); seeds past the field are byes.
export function bracketOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}

const out = (p: { status?: string }) => /^(out|bye|doubtful|injury reserve|suspen)/.test(p.status ?? '');

export function playoffOdds(season: Season | null, tune: { shrink?: number; liveFloor?: number; spread?: number } = {}): Odds[] | null {
  if (!season || season.seasonOver || !season.teams.length) return null;
  const reg = season.regularSeasonWeeks;
  const P = Math.min(season.playoffTeams || 6, season.teams.length);
  const size = 2 ** Math.ceil(Math.log2(P));
  const byes = size - P;

  // Scoring averages from finished weeks.
  const scores = new Map<number, number[]>();
  for (const w of season.weeks)
    if (w.final)
      for (const m of w.matchups)
        for (const s of [m.home, m.away]) if (s) scores.set(s.espnId, [...(scores.get(s.espnId) ?? []), s.score]);
  const all = [...scores.values()].flat();
  if (all.length < 4) return null;
  const leagueMean = all.reduce((a, b) => a + b, 0) / all.length;
  const sd = Math.sqrt(all.reduce((a, b) => a + (b - leagueMean) ** 2, 0) / all.length);
  const sdW = sd * (tune.spread ?? SPREAD);
  const mu = new Map(
    season.teams.map((t) => {
      const xs = scores.get(t.espnId) ?? [];
      const k = tune.shrink ?? SHRINK;
      return [t.espnId, (xs.reduce((a, b) => a + b, 0) + k * leagueMean) / (xs.length + k)];
    }),
  );

  // A side of a game that isn't final: live score plus what its unplayed starters are projected for.
  const live = (s: Side) => {
    const left =
      s.projLive != null
        ? Math.max(0, s.projLive - s.score)
        : s.starters.filter((p) => !p.pts && !out(p)).reduce((a, p) => a + (p.proj || 0), 0);
    const total = s.starters.reduce((a, p) => a + (p.proj || 0), 0) || 1;
    return { mean: s.score + left, sd: sdW * Math.max(tune.liveFloor ?? LIVE_FLOOR, Math.sqrt(Math.min(1, left / total))) };
  };

  const cur = season.weeks.find((w) => w.week === season.currentWeek);
  const liveGames = cur && !cur.final ? cur.matchups.filter((m) => m.away) : [];
  const finalGames = new Map<string, Matchup>();
  for (const w of season.weeks)
    if (w.week > reg && w.final)
      for (const m of w.matchups) if (m.away) finalGames.set(`${w.week}:${[m.home.espnId, m.away.espnId].sort().join('-')}`, m);
  const futureReg = (season.upcoming ?? []).filter((g) => g.week <= reg);

  const rand = rng(20261);
  const normal = () => {
    const u = Math.max(1e-12, rand());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };
  const draw = (id: number) => (mu.get(id) ?? leagueMean) + sdW * normal();

  const tally = new Map(season.teams.map((t) => [t.espnId, { playoffs: 0, bye: 0, title: 0, seed: 0 }]));
  const byId = new Map(season.teams.map((t) => [t.espnId, t]));
  const regDone = season.currentWeek > reg || (season.currentWeek === reg && !!cur?.final);
  const fixedSeeds = season.currentWeek > reg ? [...season.teams].sort(standingsSort) : null;

  for (let i = 0; i < SIMS; i++) {
    // 1. Finish the regular season.
    let order: Team[];
    if (fixedSeeds) order = fixedSeeds;
    else {
      const w = new Map(season.teams.map((t) => [t.espnId, t.w + t.t / 2]));
      const pf = new Map(season.teams.map((t) => [t.espnId, t.pf]));
      const play = (a: number, b: number, sa: number, sb: number) => {
        pf.set(a, pf.get(a)! + sa);
        pf.set(b, pf.get(b)! + sb);
        const win = sa > sb ? a : b;
        w.set(win, w.get(win)! + 1);
      };
      if (!regDone)
        for (const m of liveGames) {
          const h = live(m.home);
          const a = live(m.away!);
          play(m.home.espnId, m.away!.espnId, h.mean + h.sd * normal(), a.mean + a.sd * normal());
        }
      for (const g of futureReg) play(g.home, g.away, draw(g.home), draw(g.away));
      order = [...season.teams].sort((x, y) => w.get(y.espnId)! - w.get(x.espnId)! || pf.get(y.espnId)! - pf.get(x.espnId)!);
    }
    order.slice(0, P).forEach((t, k) => {
      const r = tally.get(t.espnId)!;
      r.playoffs++;
      r.seed += k + 1;
      if (k < byes) r.bye++;
    });

    // 2. The bracket.
    let field: (number | null)[] = bracketOrder(size).map((s) => (s <= P ? order[s - 1].espnId : null));
    let week = reg + 1;
    while (field.length > 1) {
      const next: (number | null)[] = [];
      for (let k = 0; k < field.length; k += 2) {
        const a = field[k];
        const b = field[k + 1];
        if (a == null || b == null) {
          next.push(a ?? b);
          continue;
        }
        const done = finalGames.get(`${week}:${[a, b].sort().join('-')}`);
        const inPlay = week === season.currentWeek ? liveGames.find((m) => [m.home.espnId, m.away!.espnId].sort().join() === [a, b].sort().join()) : undefined;
        let winner: number;
        if (done) winner = done.home.score >= done.away!.score ? done.home.espnId : done.away!.espnId;
        else if (inPlay) {
          const h = live(inPlay.home);
          const v = live(inPlay.away!);
          winner = h.mean + h.sd * normal() >= v.mean + v.sd * normal() ? inPlay.home.espnId : inPlay.away!.espnId;
        } else winner = draw(a) >= draw(b) ? a : b;
        next.push(winner);
      }
      field = next;
      week += season.settings?.playoffRoundWeeks || 1;
    }
    if (field[0] != null) tally.get(field[0])!.title++;
  }

  // Where ESPN publishes its own playoff chance (and clinch / elimination), that's the one shown.
  const espn = season.espnOdds ?? {};
  return [...tally.entries()]
    .map(([id, r]) => ({
      team: byId.get(id)!,
      clinch: espn[String(id)]?.clinch,
      playoffs: espn[String(id)]?.playoffPct ?? r.playoffs / SIMS,
      bye: espn[String(id)]?.clinch === 'TOP_SEED_BYE' ? 1 : r.bye / SIMS,
      title: r.title / SIMS,
      seed: r.playoffs ? r.seed / r.playoffs : 0,
    }))
    .sort((a, b) => b.title - a.title || b.playoffs - a.playoffs);
}
