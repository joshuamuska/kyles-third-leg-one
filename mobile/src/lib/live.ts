import type { Season, Side } from '@/lib/types';
import type { LiveRow, LiveSide } from '@/lib/supabase';

// Lays the near-live scores over the season file: only when they're newer than the file and for
// the same week, matching games by key and players by id.
export function withLive(season: Season | null, live: LiveRow | null): Season | null {
  if (!season || !live || live.season !== season.season) return season;
  const fileTime = new Date(season.updated.replace(/\+00:00$/, 'Z')).getTime();
  if (new Date(live.updated).getTime() <= fileTime) return season;
  const games = new Map(live.games.map((g) => [g.key, g]));
  const apply = (s: Side, l: LiveSide | undefined): Side =>
    !l
      ? s
      : {
          ...s,
          score: l.score,
          projLive: l.projLive ?? s.projLive,
          starters: s.starters.map((p) => (String(p.id) in l.pts ? { ...p, pts: l.pts[String(p.id)] } : p)),
          bench: s.bench?.map((p) => (String(p.id) in l.pts ? { ...p, pts: l.pts[String(p.id)] } : p)),
        };
  return {
    ...season,
    liveUpdated: live.updated,
    weeks: season.weeks.map((w) =>
      w.week !== live.week || w.final
        ? w
        : {
            ...w,
            matchups: w.matchups.map((m) => {
              const g = games.get(m.key);
              if (!g || !m.away) return m;
              const byId = new Map([g.home, g.away].map((x) => [x.espnId, x]));
              return { ...m, home: apply(m.home, byId.get(m.home.espnId)), away: apply(m.away, byId.get(m.away.espnId)) };
            }),
          },
    ),
  };
}
