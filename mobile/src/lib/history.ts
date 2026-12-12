import { useLeague } from '@/lib/league';
import type { HistoryRow } from '@/lib/types';

// Final standings by season. 2021-2025 are the hand-entered records (final standings only);
// finished ESPN seasons (2026 on) are added from their data once they're over.
export function useAllHistory(): HistoryRow[] {
  const { history, seasons } = useLeague();
  const espn = seasons
    .filter((s) => s.seasonOver)
    .flatMap((s) =>
      s.teams
        .filter((t) => t.manager)
        .map((t) => ({
          year: s.season,
          id: t.manager!,
          team: t.name.trim(),
          w: t.w,
          l: t.l,
          place: t.final || t.seed,
          po: t.seed > 0 && t.seed <= s.playoffTeams,
        })),
    );
  const years = new Set(espn.map((r) => r.year));
  return [...history.filter((r) => !years.has(r.year)), ...espn];
}
