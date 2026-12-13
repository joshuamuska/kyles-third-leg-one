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

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson<T>(path: string): Promise<T> {
  // A changing query string skips any stale copy GitHub Pages or the phone might have cached.
  // Coming back to the app, the phone's connection often isn't up yet, so a failure is retried
  // twice before giving up.
  let last: unknown;
  for (const delay of [0, 1500, 4000]) {
    if (delay) await wait(delay);
    try {
      const r = await fetch(`${SITE_URL}${path}?t=${Date.now()}`);
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return (await r.json()) as T;
    } catch (e) {
      last = e;
    }
  }
  throw last;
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

// Eastern time without Intl time zones (the iPhone's JS engine doesn't handle every Intl option,
// and a failure here once switched live scores off): US daylight time runs from 2am on the second
// Sunday of March to 2am on the first Sunday of November.
function easternNow(now = new Date()): { day: number; hour: number } {
  const y = now.getUTCFullYear();
  const nthSunday = (month: number, n: number) => {
    const first = new Date(Date.UTC(y, month, 1)).getUTCDay();
    return 1 + ((7 - first) % 7) + 7 * (n - 1);
  };
  const dstStart = Date.UTC(y, 2, nthSunday(2, 2), 7); // 2am EST
  const dstEnd = Date.UTC(y, 10, nthSunday(10, 1), 6); // 2am EDT
  const offset = now.getTime() >= dstStart && now.getTime() < dstEnd ? -4 : -5;
  const e = new Date(now.getTime() + offset * 3600 * 1000);
  return { day: e.getUTCDay(), hour: e.getUTCHours() };
}

// NFL game windows, Eastern time: Thursday, Saturday (late season), Sunday and Monday nights,
// generously. The ESPN update runs every 10 minutes then, so the app checks for new scores often.
export function gameTime(now = new Date()): boolean {
  const { day, hour } = easternNow(now); // 0 = Sunday
  if (day === 0) return hour >= 9;
  if (day === 6) return hour >= 12;
  if (day === 1) return hour < 2 || hour >= 19;
  if (day === 2 || day === 5) return hour < 2;
  if (day === 4) return hour >= 12; // Thanksgiving day games too
  return false;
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

  // After a failed download, keep trying every 30 seconds while the app is open.
  useEffect(() => {
    if (!error) return;
    const t = setInterval(() => {
      if (AppState.currentState === 'active') refresh(true);
    }, 30 * 1000);
    return () => clearInterval(t);
  }, [error, refresh]);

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
