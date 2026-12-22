import { ESPN_IMG } from '@/lib/config';
import { Palette, type Colors } from '@/lib/theme';
import type { Managers, Player, Team } from '@/lib/types';

export const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '–');
export const f1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '–');
export const rec = (t: { w: number; l: number; t?: number }) => `${t.w}-${t.l}${t.t ? `-${t.t}` : ''}`;
export const ord = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

export const managerName = (M: Managers, id: string | null | undefined, fallback = 'Unknown') =>
  (id && M[id]?.name) || fallback;

// Each manager's own color: avatars, game cards, the bracket and charts. Former managers use the one
// in managers.json.
const COLORS: Record<string, string> = {
  josh: '#3B82F6',
  brett: '#C2410C',
  kyle: '#7C3AED',
  tyler: '#15803D',
  keith: '#F59E0B',
  cody: '#DB2777',
  brandon: '#0D9488',
  noah: '#84CC16',
  reis: '#E11D48',
  brad: '#64748B',
};
// The deeper ones sink into a black background, so dark mode uses a brighter shade of each.
const ON_DARK: Record<string, string> = {
  josh: '#4A90FF',
  brett: '#F0641E',
  kyle: '#9A66FF',
  tyler: '#1FAF55',
  keith: '#FFB020',
  cody: '#F0479C',
  brandon: '#14B8A6',
  noah: '#9BDB2B',
  reis: '#FB4562',
  brad: '#8C9DB5',
};
// Pass the screen's colors (useColors) so the shade fits light or dark.
export const managerColor = (M: Managers, id: string | null | undefined, c: Colors) =>
  (id && ((c === Palette.dark && ON_DARK[id]) || COLORS[id] || M[id]?.color)) || '#5B6370';

// Both colors for a game. Cody's pink and Reis's rose are close, so the second one goes a shade lighter.
export function gameColors(M: Managers, a: string | null | undefined, b: string | null | undefined, c: Colors): [string, string] {
  const pair = [a, b].sort().join();
  return [managerColor(M, a, c), pair === 'cody,reis' ? '#FB923C' : managerColor(M, b, c)];
}

export const initials = (full: string) =>
  full
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

export const teamName = (t: { name: string }) => t.name.trim();

// Same ESPN image URLs the website uses: headshots for players, team logos for D/ST.
const NFL_ABBR: Record<number, string> = {
  1: 'ATL', 2: 'BUF', 3: 'CHI', 4: 'CIN', 5: 'CLE', 6: 'DAL', 7: 'DEN', 8: 'DET', 9: 'GB', 10: 'TEN', 11: 'IND',
  12: 'KC', 13: 'LV', 14: 'LAR', 15: 'MIA', 16: 'MIN', 17: 'NE', 18: 'NO', 19: 'NYG', 20: 'NYJ', 21: 'PHI', 22: 'ARI',
  23: 'PIT', 24: 'LAC', 25: 'SF', 26: 'SEA', 27: 'TB', 28: 'WSH', 29: 'CAR', 30: 'JAX', 33: 'BAL', 34: 'HOU',
};
export function playerImage(p: Pick<Player, 'id' | 'pos' | 'nfl'>): string | null {
  const dst = p.pos === 'D/ST' || (p.id != null && p.id < 0);
  if (dst) {
    let nfl = p.nfl;
    if ((!nfl || nfl === 'FA') && p.id != null && p.id < 0) nfl = NFL_ABBR[-16000 - p.id];
    return nfl && nfl !== 'FA' ? `${ESPN_IMG}teamlogos/nfl/500/${nfl.toLowerCase()}.png&w=80&h=80` : null;
  }
  return p.id != null ? `${ESPN_IMG}headshots/nfl/players/full/${p.id}.png&w=96&h=70&scale=crop` : null;
}

const SLOT_ORDER = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'D/ST', 'K'];
export const slotName = (s: string) => (s === 'RB/WR/TE' || s === 'WR/TE' || s === 'RB/WR' ? 'FLEX' : s);
export const slotRank = (s: string) => {
  const i = SLOT_ORDER.indexOf(slotName(s));
  return i < 0 ? SLOT_ORDER.length : i;
};

export const statusLabel = (s?: string) => {
  if (!s) return '';
  const short: Record<string, string> = { bye: 'BYE', out: 'OUT', questionable: 'Q', doubtful: 'D', probable: 'P' };
  return short[s.toLowerCase()] ?? s.replace(/_/g, ' ').toUpperCase();
};

export const standingsSort = (a: Team, b: Team) =>
  (a.seed || 99) - (b.seed || 99) || b.w - a.w || b.pf - a.pf;

export function ago(t: string) {
  const s = Math.max(0, (Date.now() - new Date(t).getTime()) / 1000);
  const d = s / 86400;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (d < 30) return `${Math.floor(d)}d ago`;
  if (d < 365) return `${Math.floor(d / 30)}mo ago`;
  return `${Math.floor(d / 365)}y ago`;
}

// A side's projected total the way ESPN shows it: the live projection from the update (points so
// far plus what's left of each starter's projection), or the pregame sum for older data.
export const projTotal = (s: { starters: { proj?: number }[]; projLive?: number }) =>
  s.projLive ?? s.starters.reduce((t, p) => t + (p.proj || 0), 0);
