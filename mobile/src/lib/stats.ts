// League calculations, written to match the website's own (index.html), so both show the same numbers.
import type { HistoryRow, Managers, Season, Team, Transaction, Week } from '@/lib/types';

export const pct = (w: number, l: number) => (w + l ? w / (w + l) : 0);
export const fmtPct = (p: number) => p.toFixed(3).replace(/^0/, '');

// The newest week whose games are all final.
export function lastFinal(s: Season | null): Week | undefined {
  return s ? [...s.weeks].reverse().find((w) => w.final) : undefined;
}

// True while the ESPN season is running and isn't in the finished history yet.
export function inProgress(s: Season | null, history: HistoryRow[]) {
  return !!s && !s.seasonOver && !history.some((r) => r.year === s.season);
}

export type AllTime = {
  id: string;
  seasons: number;
  w: number;
  l: number;
  t: number;
  p: number;
  titles: number;
  top3: number;
  po: number;
  avg: number | null;
};

// Regular-season records from every finished season, plus the season in progress (record and
// seasons only; titles, top 3s, playoffs and average finish count once a season is over).
export function allTimeRows(managers: Managers, history: HistoryRow[], live: Season | null): AllTime[] {
  const going = inProgress(live, history);
  return Object.keys(managers)
    .map((id) => {
      const rows = history.filter((r) => r.id === id);
      const t = going ? live!.teams.find((x) => x.manager === id) : undefined;
      const w = rows.reduce((a, r) => a + r.w, 0) + (t?.w ?? 0);
      const l = rows.reduce((a, r) => a + r.l, 0) + (t?.l ?? 0);
      const ti = t?.t ?? 0;
      return {
        id,
        seasons: rows.length + (t ? 1 : 0),
        w,
        l,
        t: ti,
        p: pct(w + ti / 2, l + ti / 2),
        titles: rows.filter((r) => r.place === 1).length,
        top3: rows.filter((r) => r.place <= 3).length,
        po: rows.filter((r) => r.po).length,
        avg: rows.length ? rows.reduce((a, r) => a + r.place, 0) / rows.length : null,
      };
    })
    .filter((s) => s.seasons);
}

// A period after "No.", "Jr.", "vs." or an initial ("T. Lawrence") doesn't end the sentence.
const notAnEnd = /(?:^|[^A-Za-z])(?:No|Jr|Sr|St|vs|Mr|Dr|[A-Z])\.$/;
export const firstSentence = (s: string) => {
  for (const m of s.matchAll(/[.!?](?=\s|$)/g)) {
    const end = s.slice(0, m.index + 1);
    if (!notAnEnd.test(end)) return end.trim();
  }
  return s.trim();
};

export type WireReport = {
  fresh: boolean;
  adds: number;
  drops: number;
  trades: number;
  items: [string, string][];
};

// The home page's "Wire report": the last 7 days of moves (or the latest few if it's been quiet).
export function wireReport(d: Season | null, managers: Managers): WireReport | null {
  const all = d?.transactions;
  if (!d || !all?.length) return null;
  const teamName = (espnId: number | undefined) => {
    const t: Team | undefined = d.teams.find((x) => x.espnId === espnId);
    return (t?.manager && managers[t.manager]?.name) || t?.owner || 'Someone';
  };
  const now = new Date(d.updated.replace(/\+00:00$/, 'Z')).getTime();
  let list: Transaction[] = all.filter((x) => x.date && now - x.date <= 7 * 864e5);
  const fresh = list.length > 0;
  if (!fresh) list = all.slice(0, 5);
  const moves = list.flatMap((x) => x.moves);
  const count: Record<string, number> = {};
  list.forEach((x) =>
    new Set(x.moves.map((m) => m.team ?? (m as { to?: number }).to)).forEach((id) => {
      count[String(id)] = (count[String(id)] || 0) + 1;
    }),
  );
  const busy = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  const regret = all
    .flatMap((x) => x.moves.filter((m) => m.action === 'drop' && m.since != null))
    .sort((a, b) => (b.since ?? 0) - (a.since ?? 0))[0];
  const latest = list[0];
  const isTrade = latest.types.includes('trade');
  const latestLine = isTrade
    ? `${[...new Set(latest.moves.map((m) => (m as { to?: number }).to))].map(teamName).join(' and ')} made a trade`
    : `${teamName(latest.moves[0]?.team)} ${latest.moves.map((m) => `${m.action === 'add' ? 'added' : 'dropped'} ${m.name}`).join(', ')}`;
  const items: [string, string][] = [['Latest move', latestLine]];
  if (busy && busy[1] > 1) items.push(['Busiest manager', `${teamName(Number(busy[0]))}, ${busy[1]} moves`]);
  if (regret && (regret.since ?? 0) >= 10)
    items.push(['Drop of the year', `${teamName(regret.team)} cut ${regret.name}, who has scored ${regret.since!.toFixed(1)} since`]);
  return {
    fresh,
    adds: moves.filter((m) => m.action === 'add').length,
    drops: moves.filter((m) => m.action === 'drop').length,
    trades: list.filter((x) => x.types.includes('trade')).length,
    items,
  };
}
