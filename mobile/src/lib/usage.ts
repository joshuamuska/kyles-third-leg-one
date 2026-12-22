// How NFL teams use the league's running backs, receivers and tight ends, for the Analytics page.
import type { StatKey, usePlayerStats } from '@/lib/player-stats';
import type { Season } from '@/lib/types';

type StatFile = NonNullable<ReturnType<typeof usePlayerStats>['file']>;

export const MIN_TOUCHES = 50;
export const MIN_POINTS = 80;

export type Usage = {
  id: number;
  name: string;
  pos: string;
  nfl: string;
  owner: number | null; // ESPN team id
  games: number;
  pts: number;
  targets: number;
  carries: number;
  touches: number; // carries and catches
  tds: number;
  perTouch: number;
  tdShare: number;
};

// ESPN's scoring ids for a rushing and a receiving touchdown.
const RUSH_TD = 25;
const REC_TD = 43;

export function usage(file: StatFile, season: Season): Usage[] {
  const owner = new Map<number, number>();
  season.rosters?.forEach((r) => r.players.forEach((p) => owner.set(p.id, r.espnId)));
  const worth = (id: number) => season.settings?.scoring?.find((s) => s.id === id)?.points ?? 6;
  const [rushTd, recTd] = [worth(RUSH_TD), worth(REC_TD)];
  const out: Usage[] = [];
  for (const [id, p] of Object.entries(file.players)) {
    if (!['RB', 'WR', 'TE'].includes(p.pos)) continue;
    const weeks = Object.entries(p.weeks).filter(([w, g]) => g.pts != null && (season.seasonOver || Number(w) < season.currentWeek)).map(([, g]) => g);
    if (!weeks.length) continue;
    const t = (k: StatKey) => weeks.reduce((a, g) => a + (g.stats?.[k] ?? 0), 0);
    const pts = weeks.reduce((a, g) => a + (g.pts ?? 0), 0);
    const touches = t('car') + t('rec');
    out.push({
      id: Number(id),
      name: p.name,
      pos: p.pos,
      nfl: '',
      owner: owner.get(Number(id)) ?? null,
      games: weeks.length,
      pts,
      targets: t('tgt'),
      carries: t('car'),
      touches,
      tds: t('rutd') + t('retd'),
      perTouch: touches ? pts / touches : 0,
      tdShare: pts > 0 ? (t('rutd') * rushTd + t('retd') * recTd) / pts : 0,
    });
  }
  return out;
}
