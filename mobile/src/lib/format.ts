import { ESPN_IMG, SITE_URL } from '@/lib/config';
import { Palette, type Colors } from '@/lib/theme';
import type { Manager, Managers, Player, Team } from '@/lib/types';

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

// The colors a manager can pick: [name, light mode, dark mode]. The deeper ones sink into a black
// background, so dark mode uses a brighter shade. The keys match the list in supabase/colors.sql.
export const SWATCHES: Record<string, [string, string, string]> = {
  blue: ['Blue', '#3B82F6', '#4A90FF'],
  navy: ['Navy', '#1E3A8A', '#5470D6'],
  sky: ['Sky', '#0EA5E9', '#45C4FF'],
  teal: ['Teal', '#0D9488', '#14B8A6'],
  green: ['Green', '#15803D', '#1FAF55'],
  lime: ['Lime', '#84CC16', '#9BDB2B'],
  olive: ['Olive', '#6B6B1A', '#A3A33A'],
  amber: ['Amber', '#F59E0B', '#FFB020'],
  orange: ['Burnt orange', '#C2410C', '#F0641E'],
  coral: ['Coral', '#FB7A5C', '#FF8F75'],
  rose: ['Rose', '#E11D48', '#FB4562'],
  maroon: ['Maroon', '#7F1D1D', '#B23A3A'],
  brown: ['Brown', '#7B4B2A', '#B27B52'],
  pink: ['Pink', '#DB2777', '#F0479C'],
  magenta: ['Magenta', '#C026D3', '#E05CF0'],
  purple: ['Purple', '#7C3AED', '#9A66FF'],
  violet: ['Lavender', '#A78BFA', '#C3B1FF'],
  slate: ['Slate', '#64748B', '#8C9DB5'],
};
const DEFAULTS: Record<string, string> = {
  josh: 'blue',
  brett: 'orange',
  kyle: 'purple',
  tyler: 'green',
  keith: 'amber',
  cody: 'pink',
  brandon: 'teal',
  noah: 'lime',
  reis: 'rose',
  brad: 'slate',
};

// The color a manager picked in Settings, or his default. Former managers have neither.
export const swatchOf = (M: Managers, id: string) => {
  const pick = M[id]?.pick;
  return pick && SWATCHES[pick] ? pick : DEFAULTS[id];
};
// Each manager's own color: avatars, game cards, the bracket and charts. Former managers use the one
// in managers.json. Pass the screen's colors (useColors) so the shade fits light or dark.
export const managerColor = (M: Managers, id: string | null | undefined, c: Colors) => {
  const s = id ? SWATCHES[swatchOf(M, id)] : undefined;
  return (s && s[c === Palette.dark ? 2 : 1]) || (id && M[id]?.color) || '#5B6370';
};

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
// How different two colors look, roughly 0 to 765 (the usual "redmean" formula).
const apart = (a: string, b: string) => {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  const r = (r1 + r2) / 2;
  return Math.sqrt((2 + r / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - r) / 256) * (b1 - b2) ** 2);
};
const blend = (hex: string, to: number, by: number) =>
  '#' + rgb(hex).map((v) => Math.round(v + (to - v) * by).toString(16).padStart(2, '0')).join('');

// Both colors for a game. When they're too close to tell apart, the second one goes lighter or darker.
export function gameColors(M: Managers, a: string | null | undefined, b: string | null | undefined, c: Colors): [string, string] {
  const x = managerColor(M, a, c);
  const y = managerColor(M, b, c);
  if (apart(x, y) >= 120) return [x, y];
  const light = blend(y, 255, 0.5);
  const dark = blend(y, 0, 0.45);
  return [x, apart(x, light) >= apart(x, dark) ? light : dark];
}

// His ESPN Fantasy picture, or the photo in managers.json.
export const managerPhoto = (m: Manager | undefined) => {
  const p = m?.logo || m?.photo;
  return p ? (p.startsWith('https://') ? p : `${SITE_URL}${p}`) : null;
};

export const initials = (full: string) =>
  full
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

export const teamName = (t: { name: string }) => t.name.trim();

// Player headshots and D/ST team logos from ESPN. Small ones match the website's; a big picture (the
// player page) asks for a sharper copy.
const NFL_ABBR: Record<number, string> = {
  1: 'ATL', 2: 'BUF', 3: 'CHI', 4: 'CIN', 5: 'CLE', 6: 'DAL', 7: 'DEN', 8: 'DET', 9: 'GB', 10: 'TEN', 11: 'IND',
  12: 'KC', 13: 'LV', 14: 'LAR', 15: 'MIA', 16: 'MIN', 17: 'NE', 18: 'NO', 19: 'NYG', 20: 'NYJ', 21: 'PHI', 22: 'ARI',
  23: 'PIT', 24: 'LAC', 25: 'SF', 26: 'SEA', 27: 'TB', 28: 'WSH', 29: 'CAR', 30: 'JAX', 33: 'BAL', 34: 'HOU',
};
export function playerImage(p: Pick<Player, 'id' | 'pos' | 'nfl'>, big = false): string | null {
  const dst = p.pos === 'D/ST' || (p.id != null && p.id < 0);
  if (dst) {
    let nfl = p.nfl;
    if ((!nfl || nfl === 'FA') && p.id != null && p.id < 0) nfl = NFL_ABBR[-16000 - p.id];
    return nfl && nfl !== 'FA' ? `${ESPN_IMG}teamlogos/nfl/500/${nfl.toLowerCase()}.png&${big ? 'w=300&h=300' : 'w=80&h=80'}` : null;
  }
  return p.id != null ? `${ESPN_IMG}headshots/nfl/players/full/${p.id}.png&${big ? 'w=426&h=310' : 'w=96&h=70'}&scale=crop` : null;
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
