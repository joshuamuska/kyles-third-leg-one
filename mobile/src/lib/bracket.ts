import { bracketOrder } from '@/lib/odds';
import { projTotal, standingsSort } from '@/lib/format';
import type { Season, Team } from '@/lib/types';

// The winners' bracket: seeds from the final standings (ESPN's playoff seeds), a fixed bracket
// (no reseeding), and each game's score from ESPN's WINNERS_BRACKET matchups. Before the regular
// season ends it's the bracket if the standings hold.

export type Entrant = { team: Team; seed: number } | { from: string } | null; // null = bye
export type BracketGame = {
  round: number;
  weeks: number[];
  a: Entrant;
  b: Entrant;
  scoreA?: number;
  scoreB?: number;
  projA?: number;
  projB?: number;
  final: boolean;
  live: boolean;
  upcoming?: boolean; // scheduled, nobody has scored yet
  winner?: { team: Team; seed: number };
  key?: string; // matchup to open (single-week rounds)
};
export type Bracket = { rounds: BracketGame[][]; names: string[]; projected: boolean; champion?: { team: Team; seed: number } };

const known = (e: Entrant): e is { team: Team; seed: number } => !!e && 'team' in e;

export function buildBracket(season: Season | null): Bracket | null {
  if (!season?.teams.length || !season.regularSeasonWeeks) return null;
  const reg = season.regularSeasonWeeks;
  const rw = season.settings?.playoffRoundWeeks || 1;
  const P = Math.min(season.playoffTeams || 6, season.teams.length);
  let size = 1;
  while (size < P) size *= 2;
  const regWeek = season.weeks.find((w) => w.week === reg);
  const settled = season.currentWeek > reg || !!regWeek?.final || season.seasonOver;
  const order = [...season.teams].sort(standingsSort);
  const bySeed = (s: number) => (s <= P ? { team: order[s - 1], seed: s } : null);

  let entrants: Entrant[] = bracketOrder(size).map(bySeed);
  const rounds: BracketGame[][] = [];
  for (let r = 1; entrants.length > 1; r++) {
    const weeks = Array.from({ length: rw }, (_, i) => reg + (r - 1) * rw + i + 1);
    const games: BracketGame[] = [];
    const next: Entrant[] = [];
    for (let i = 0; i < entrants.length; i += 2) {
      const a = entrants[i];
      const b = entrants[i + 1];
      const g: BracketGame = { round: r, weeks, a, b, final: false, live: false };
      if (!a || !b) {
        // A bye: the seed moves straight on.
        g.final = true;
        g.winner = known(a) ? a : known(b) ? b : undefined;
        next.push(a ?? b);
        games.push(g);
        continue;
      }
      if (known(a) && known(b)) {
        const ids = [a.team.espnId, b.team.espnId];
        const ms = season.weeks
          .filter((w) => weeks.includes(w.week))
          .flatMap((w) => w.matchups.filter((m) => m.away && ids.includes(m.home.espnId) && ids.includes(m.away.espnId)));
        if (ms.length) {
          const side = (id: number, m: (typeof ms)[number]) => (m.home.espnId === id ? m.home : m.away!);
          g.scoreA = ms.reduce((t, m) => t + side(a.team.espnId, m).score, 0);
          g.scoreB = ms.reduce((t, m) => t + side(b.team.espnId, m).score, 0);
          g.final = ms.length === rw && ms.every((m) => m.final);
          // Live once points are on the board; before kickoff it's just the projection.
          g.live = !g.final && (g.scoreA > 0 || g.scoreB > 0);
          g.upcoming = !g.final && !g.live;
          if (!g.final) {
            g.projA = ms.reduce((t, m) => t + (m.final ? side(a.team.espnId, m).score : projTotal(side(a.team.espnId, m))), 0);
            g.projB = ms.reduce((t, m) => t + (m.final ? side(b.team.espnId, m).score : projTotal(side(b.team.espnId, m))), 0);
          }
          if (rw === 1) g.key = ms[0].key;
          if (g.final) g.winner = g.scoreA > g.scoreB || (g.scoreA === g.scoreB && a.seed < b.seed) ? a : b;
        }
      }
      next.push(g.winner ?? { from: known(a) && known(b) ? `Winner of ${a.seed}/${b.seed}` : 'TBD' });
      games.push(g);
    }
    rounds.push(games);
    entrants = next;
  }
  const final = rounds.at(-1)?.[0];
  const n = rounds.length;
  const names = rounds.map((_, i) => (i === n - 1 ? 'Championship' : i === n - 2 ? 'Semifinals' : i === n - 3 ? 'Quarterfinals' : 'First round'));
  return { rounds, names, projected: !settled, champion: final?.winner };
}
