import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import historyRows from '@/data/history.json';
import { SITE_URL } from '@/lib/config';
import type { Articles, HistoryRow, Managers, Rules, Season } from '@/lib/types';

// Everything the app shows comes from these files on the website. The last good copy is kept on the
// phone, so the app opens instantly and still works with no signal; fresh copies load in the background.
type League = {
  managers: Managers;
  season: Season | null;
  seasons: Season[]; // every ESPN season, newest first (2026 on)
  articles: Articles | null;
  rules: Rules | null;
  history: HistoryRow[]; // hand-entered 2021-2025 final standings (final, bundled with the app)
  loading: boolean;
  error: string | null;
  refresh: (force?: boolean) => Promise<void>;
};

type Snapshot = Omit<League, 'loading' | 'error' | 'refresh' | 'history'>;

const CACHE_KEY = 'league-cache-v1';
const EMPTY: Snapshot = { managers: {}, season: null, seasons: [], articles: null, rules: null };
const Ctx = createContext<League | null>(null);

async function getJson<T>(path: string): Promise<T> {
  // A changing query string skips any stale copy GitHub Pages or the phone might have cached.
  const r = await fetch(`${SITE_URL}${path}?t=${Date.now()}`);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return (await r.json()) as T;
}

async function download(): Promise<Snapshot> {
  const [managers, index, rules] = await Promise.all([
    getJson<Managers>('managers.json'),
    getJson<{ seasons: number[] }>('data/index.json'),
    getJson<Rules>('rules.json').catch(() => null),
  ]);
  const years = [...index.seasons].sort((a, b) => b - a);
  const [seasons, articles] = await Promise.all([
    Promise.all(years.map((y) => getJson<Season>(`data/${y}.json`))),
    years.length ? getJson<Articles>(`data/articles/${years[0]}.json`).catch(() => null) : Promise.resolve(null),
  ]);
  return { managers, season: seasons[0] ?? null, seasons, articles, rules };
}

export function LeagueProvider({ children }: { children: ReactNode }) {
  const [snap, setSnap] = useState<Snapshot>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const lastFetch = useRef(0);
  const refresh = useCallback(async (force = false) => {
    // The site updates once a day, so coming back to the app doesn't need a fresh download every time.
    if (!force && Date.now() - lastFetch.current < 5 * 60 * 1000) return;
    lastFetch.current = Date.now();
    setLoading(true);
    try {
      const fresh = await download();
      setSnap(fresh);
      setError(null);
      AsyncStorage.setItem(CACHE_KEY, JSON.stringify(fresh)).catch(() => {});
    } catch {
      lastFetch.current = 0;
      setError("Couldn't reach the league site. Showing the last saved data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(CACHE_KEY)
      .then((raw) => {
        if (raw) setSnap((cur) => (cur.season ? cur : (JSON.parse(raw) as Snapshot)));
      })
      .catch(() => {})
      .finally(() => refresh(true));
    // Pick up the daily update when the app comes back to the foreground.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const value = useMemo<League>(
    () => ({ ...snap, history: historyRows as HistoryRow[], loading, error, refresh }),
    [snap, loading, error, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLeague() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLeague outside LeagueProvider');
  return v;
}
