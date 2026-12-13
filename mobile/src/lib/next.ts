import { standingsSort } from '@/lib/format';
import type { Matchup, Season, Team } from '@/lib/types';

// Who plays whom next week. Uses the games ESPN has already scheduled; for the first playoff round,
// before ESPN seeds it, it builds the bracket from the current standings ("if the standings hold").
export type NextGame = { a: Team; b: Team | null; label?: string }; // b null = bye
export type NextWeek = { week: number; playoff: boolean; projected: boolean; games: NextGame[]; note?: string };

export function nextWeek(season: Season | null): NextWeek | null {
  if (!season || season.seasonOver) return null;
  const week = season.currentWeek + 1;
  const reg = season.regularSeasonWeeks;
  const rounds = Math.ceil(Math.log2(Math.max(2, season.playoffTeams || 6)));
  if (week > reg + rounds * (season.settings?.playoffRoundWeeks || 1)) return null;
  const byId = new Map(season.teams.map((t) => [t.espnId, t]));

  const set = (season.upcoming ?? []).filter((g) => g.week === week && byId.has(g.home) && byId.has(g.away));
  if (set.length) {
    return {
      week,
      playoff: week > reg,
      projected: false,
      games: set.map((g) => ({ a: byId.get(g.home)!, b: byId.get(g.away)!, label: week > reg && !g.playoff ? 'Consolation' : undefined })),
    };
  }

  if (week === reg + 1) {
    // Seeds 1..byes sit out round one; the rest pair off highest vs lowest.
    const order = [...season.teams].sort(standingsSort);
    const P = Math.min(season.playoffTeams || 6, order.length);
    const byes = 2 ** Math.ceil(Math.log2(P)) - P;
    const games: NextGame[] = order.slice(0, byes).map((t, i) => ({ a: t, b: null, label: `Seed ${i + 1}` }));
    for (let i = byes; i < byes + (P - byes) / 2; i++)
      games.push({ a: order[i], b: order[P - 1 - (i - byes)], label: `Seed ${i + 1} vs ${P - (i - byes)}` });
    return {
      week,
      playoff: true,
      projected: true,
      games,
      note: `If the standings hold after week ${reg}. ESPN sets the bracket (and the consolation games) once week ${reg} is final.`,
    };
  }
  return { week, playoff: true, projected: true, games: [], note: `The next round is set once week ${season.currentWeek}'s games are final.` };
}

// Games two teams have already played this season, most recent first.
export function meetings(season: Season, a: number, b: number): { week: number; m: Matchup }[] {
  return season.weeks
    .flatMap((w) => w.matchups.filter((m) => m.final && m.away && [m.home.espnId, m.away.espnId].sort().join() === [a, b].sort().join()).map((m) => ({ week: w.week, m })))
    .reverse();
}
