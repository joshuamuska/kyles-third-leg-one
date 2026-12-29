import { useAllHistory } from '@/lib/history';
import { useLeague } from '@/lib/league';
import type { HistoryRow, TrophyDef } from '@/lib/types';

const FIRST_ESPN_YEAR = 2026; // earlier seasons are the hand-entered final standings

// The same rule as the website's trophyWinner().
function winnerOf(t: TrophyDef, rows: HistoryRow[]): HistoryRow | undefined {
  if (!rows.length) return undefined;
  const p = rows[0].year < FIRST_ESPN_YEAR && t.historicPlace != null ? t.historicPlace : t.place;
  if (p === 'consolation') return rows.filter((r) => !r.po).sort((a, b) => a.place - b.place)[0];
  const place = p === 'last' ? Math.max(...rows.map((r) => r.place)) : p;
  return rows.find((r) => r.place === place);
}

// Every trophy with everyone who has won it, newest first.
export type Case = { t: TrophyDef; wins: HistoryRow[] };

export function useCases(): Case[] {
  const { trophies } = useLeague();
  const all = useAllHistory();
  const years = [...new Set(all.map((r) => r.year))].sort((a, b) => b - a);
  return trophies
    .map((t) => ({ t, wins: years.map((y) => winnerOf(t, all.filter((r) => r.year === y))).filter((r): r is HistoryRow => !!r) }))
    .filter((x) => x.wins.length);
}
