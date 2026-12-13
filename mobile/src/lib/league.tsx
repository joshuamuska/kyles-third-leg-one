import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import historyRows from '@/data/history.json';
import { SITE_URL } from '@/lib/config';
import { withLive } from '@/lib/live';
import { loadLive, type LiveRow } from '@/lib/supabase';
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

// NFL game windows, Eastern time: Thursday, Saturday (late season), Sunday and Monday nights.
// The ESPN update runs every 10 minutes then, so the app checks for new scores every 3.
function gameTime(): boolean {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
    const day = parts.find((x) => x.type === 'weekday')?.value;
    const hour = Number(parts.find((x) => x.type === 'hour')?.value);
    if (day === 'Sun') return hour >= 9;
    if (day === 'Sat') return hour >= 12;
    if (day === 'Mon' || day === 'Fri' || day === 'Tue') return hour < 1 || (day === 'Mon' && hour >= 19);
    if (day === 'Thu') return hour >= 19;
    return false;
  } catch {
    return false;
  }
}
const LIVE_POLL = 3 * 60 * 1000;
const SCORES_POLL = 30 * 1000;

export function LeagueProvider({ children }: { children: ReactNode }) {
  const [snap, setSnap] = useState<Snapshot>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveRow, setLiveRow] = useState<LiveRow | null>(null);

  const lastFetch = useRef(0);
  const refresh = useCallback(async (force = false) => {
    // The data updates hourly (every 10 minutes during games), so coming back to the app within 5 minutes
    // doesn't need a fresh download.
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

  const seasonYear = useRef<number | undefined>(undefined);
  useEffect(() => {
    seasonYear.current = snap.season?.season;
  }, [snap.season?.season]);

  useEffect(() => {
    AsyncStorage.getItem(CACHE_KEY)
      .then((raw) => {
        if (raw) setSnap((cur) => (cur.season ? cur : (JSON.parse(raw) as Snapshot)));
      })
      .catch(() => {})
      .finally(() => refresh(true));
    // Pick up the latest update when the app comes back to the foreground.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    // Live scoring: while the app is open during games, pull the current season again.
    const live = setInterval(() => {
      if (AppState.currentState !== 'active' || !gameTime()) return;
      getJson<Season>(`data/${seasonYear.current}.json`)
        .then((fresh) =>
          setSnap((cur) => (cur.season?.season === fresh.season ? { ...cur, season: fresh, seasons: [fresh, ...cur.seasons.slice(1)] } : cur)),
        )
        .catch(() => {});
    }, LIVE_POLL);
    // Near-live scores: during games, read the once-a-minute ESPN scores from Supabase.
    const pullScores = () => {
      if (AppState.currentState !== 'active' || !gameTime()) return;
      loadLive()
        .then((row) => row && setLiveRow(row))
        .catch(() => {});
    };
    pullScores();
    const scores = setInterval(pullScores, SCORES_POLL);
    const sub2 = AppState.addEventListener('change', (s) => {
      if (s === 'active') pullScores();
    });
    return () => {
      sub.remove();
      sub2.remove();
      clearInterval(live);
      clearInterval(scores);
    };
  }, [refresh]);

  const value = useMemo<League>(() => {
    const season = withLive(snap.season, liveRow);
    const seasons = season && season !== snap.season ? [season, ...snap.seasons.slice(1)] : snap.seasons;
    return { ...snap, season, seasons, history: historyRows as HistoryRow[], loading, error, refresh };
  }, [snap, liveRow, loading, error, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLeague() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLeague outside LeagueProvider');
  return v;
}
