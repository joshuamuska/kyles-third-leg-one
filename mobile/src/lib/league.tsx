import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { AppState } from 'react-native';

import historyRows from '@/data/history.json';
import { SITE_URL } from '@/lib/config';
import { withLive } from '@/lib/live';
import { loadColors, loadLive, type LiveRow } from '@/lib/supabase';
import type { Articles, HistoryRow, Managers, Rules, Season, TrophyDef } from '@/lib/types';

// Everything the app shows comes from these files on the website. The last good copy is kept on the
// phone, so the app opens instantly and still works with no signal; fresh copies load in the background.
type League = {
  managers: Managers;
  season: Season | null; // the one on screen: the newest that has drafted or finished
  nextSeason: Season | null; // a newer season set up in ESPN that hasn't drafted yet
  seasons: Season[]; // every ESPN season, newest first (2026 on)
  articles: Articles | null;
  rules: Rules | null;
  trophies: TrophyDef[]; // ledger/trophies.json, the same list the website uses
  history: HistoryRow[]; // hand-entered 2021-2025 final standings (final, bundled with the app)
  ready: boolean; // the copy saved on the phone has been read (or there isn't one), so there's something to show
  loading: boolean;
  error: string | null;
  refresh: (force?: boolean) => Promise<void>;
  colorsOn: boolean; // the color picks have loaded at least once, so Settings can offer the picker
  refreshColors: () => Promise<void>;
  allArticles: Record<number, Articles>; // every season's roundups and rankings
  viewYear: number | null; // an older season someone chose to look at (null: the current one)
  setViewYear: (year: number | null) => void;
  pastYear: number | null; // set inside viewed() screens while they show an older season
};

type Snapshot = Omit<League, 'ready' | 'loading' | 'error' | 'refresh' | 'history' | 'colorsOn' | 'refreshColors' | 'allArticles' | 'pastYear' | 'viewYear' | 'setViewYear'> & { byYear: Record<number, Articles> };

// The saved copy is each file's text, exactly as downloaded, under its own key. Comparing text with the
// copy already on the phone skips the slow part (reading about 1 MB of JSON, redrawing, saving) when
// nothing changed, which is most of the time.
const FILE_KEY = 'league-file:';
const COLORS_KEY = 'manager-colors';
const OLD_CACHE_KEY = 'league-cache-v1';
const READY_LIMIT = 2500; // never hold the loading screen longer than this waiting for the saved copy
const EMPTY: Snapshot = { managers: {}, season: null, nextSeason: null, seasons: [], articles: null, rules: null, trophies: [], byYear: {} };
export const Ctx = createContext<League | null>(null);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getText(path: string): Promise<string> {
  // A changing query string skips any stale copy GitHub Pages or the phone might have cached.
  // Coming back to the app, the phone's connection often isn't up yet, so a failure is retried
  // twice before giving up.
  let last: unknown;
  for (const delay of [0, 1500, 4000]) {
    if (delay) await wait(delay);
    try {
      const r = await fetch(`${SITE_URL}${path}?t=${Date.now()}`);
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return await r.text();
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

// path -> the file's text and what it parsed to. A file is only parsed again when its text changes.
type Files = Record<string, { text: string; data: unknown }>;

function parseFile(files: Files, path: string, text: string) {
  return files[path]?.text === text ? files[path] : { text, data: JSON.parse(text) as unknown };
}

const yearsOf = (files: Files) =>
  [...((files['data/index.json']?.data as { seasons: number[] } | undefined)?.seasons ?? [])].sort((a, b) => b - a);

export function toSnapshot(files: Files): Snapshot {
  const get = <T,>(path: string) => (files[path]?.data as T | undefined) ?? null;
  const years = yearsOf(files);
  const seasons = years.map((y) => get<Season>(`data/${y}.json`)).filter((x): x is Season => !!x);
  // Between seasons the finished one stays up until the new one drafts.
  const season = seasons.find((s) => s.seasonOver || s.draft?.picks?.length) ?? seasons[0] ?? null;
  return {
    managers: get<Managers>('managers.json') ?? {},
    season,
    nextSeason: season && seasons[0] !== season ? seasons[0] : null,
    seasons,
    articles: season ? get<Articles>(`data/articles/${season.season}.json`) : null,
    byYear: Object.fromEntries(years.flatMap((y) => (get<Articles>(`data/articles/${y}.json`) ? [[y, get<Articles>(`data/articles/${y}.json`)!]] : []))),
    rules: get<Rules>('rules.json'),
    trophies: get<{ trophies: TrophyDef[] }>('ledger/trophies.json')?.trophies ?? [],
  };
}

async function readSaved(): Promise<Files> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(FILE_KEY));
  const files: Files = {};
  if (!keys.length) return files;
  for (const [k, text] of await AsyncStorage.multiGet(keys)) {
    if (text) files[k.slice(FILE_KEY.length)] = { text, data: JSON.parse(text) };
  }
  return files;
}

const checked = new Set<string>();

async function download(have: Files): Promise<Files> {
  const files: Files = {};
  const load = async (path: string) => {
    files[path] = parseFile(have, path, await getText(path));
  };
  // Optional files: the app works without them.
  const extra = (path: string) => load(path).catch(() => {});
  // A finished season hardly changes, so once there's a newer one it's downloaded once per launch.
  const once = async (path: string, year: number, get: (path: string) => Promise<void>) => {
    if (year !== years[0] && checked.has(path) && have[path]) files[path] = have[path];
    else await get(path);
    if (files[path]) checked.add(path);
  };
  await Promise.all([load('managers.json'), load('data/index.json'), extra('rules.json'), extra('ledger/trophies.json')]);
  const years = yearsOf(files);
  await Promise.all([
    ...years.map((y) => once(`data/${y}.json`, y, y === years[0] ? load : extra)),
    ...years.map((y) => once(`data/articles/${y}.json`, y, extra)),
  ]);
  return files;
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

const GAME_LENGTH = 4 * 3600 * 1000;
export const kickoffs = (season: Season | null | undefined) => season?.weeks.find((w) => w.week === season.currentWeek)?.gameTimes;

// Whether NFL games are on: from any kickoff this week until 4 hours after it, so odd days like
// Christmas count. Without the kickoff times it goes by the usual game days, Eastern time.
export function gameTime(times: string[] | undefined, now = new Date()): boolean {
  if (times?.length) return times.some((t) => now.getTime() >= Date.parse(t) && now.getTime() < Date.parse(t) + GAME_LENGTH);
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
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewYear, setViewYear] = useState<number | null>(null);
  const [liveRow, setLiveRow] = useState<LiveRow | null>(null);

  // The colors managers picked. Kept on the phone too, so the app opens in the right ones.
  const [picks, setPicks] = useState<Record<string, string> | null>(null);
  const refreshColors = useCallback(async () => {
    const fresh = await loadColors();
    setPicks((old) => (JSON.stringify(old) === JSON.stringify(fresh) ? old : fresh));
    AsyncStorage.setItem(COLORS_KEY, JSON.stringify(fresh)).catch(() => {});
  }, []);

  // The files behind snap. Takes new ones only if something changed, then saves just those.
  const files = useRef<Files>({});
  const take = useCallback((next: Files) => {
    const changed = Object.keys(next).filter((p) => next[p].text !== files.current[p]?.text);
    if (!changed.length) return;
    files.current = { ...files.current, ...next };
    const fresh = toSnapshot(files.current);
    // A transition lets taps and scrolling go first while the new data draws.
    startTransition(() => setSnap(fresh));
    AsyncStorage.multiSet(changed.map((p) => [FILE_KEY + p, next[p].text] as const))
      .then(() => AsyncStorage.removeItem(OLD_CACHE_KEY))
      .catch(() => {});
  }, []);

  const lastFetch = useRef(0);
  const refresh = useCallback(async (force = false) => {
    // The data updates hourly (every 10 minutes during games), so coming back to the app within 5 minutes
    // doesn't need a fresh download.
    if (!force && Date.now() - lastFetch.current < 5 * 60 * 1000) return;
    lastFetch.current = Date.now();
    setLoading(true);
    refreshColors().catch(() => {});
    try {
      take(await download(files.current));
      setError(null);
    } catch {
      lastFetch.current = 0;
      setError("Can't reach the league site. Showing saved data.");
    } finally {
      setLoading(false);
    }
  }, [take, refreshColors]);

  // After a failed download, keep trying every 30 seconds while the app is open.
  useEffect(() => {
    if (!error) return;
    const t = setInterval(() => {
      if (AppState.currentState === 'active') refresh(true);
    }, 30 * 1000);
    return () => clearInterval(t);
  }, [error, refresh]);

  useEffect(() => {
    // The loading screen waits for the saved copy, so the app opens on a finished screen.
    const limit = setTimeout(() => setReady(true), READY_LIMIT);
    Promise.all([readSaved(), AsyncStorage.getItem(COLORS_KEY).catch(() => null)])
      .then(async ([saved, colors]) => {
        if (colors) setPicks((now) => now ?? (JSON.parse(colors) as Record<string, string>));
        files.current = saved;
        if (Object.keys(saved).length) return setSnap(toSnapshot(saved));
        // The first open after this change: use the old-style copy once, until the download replaces it.
        const old = await AsyncStorage.getItem(OLD_CACHE_KEY);
        if (old) setSnap(JSON.parse(old) as Snapshot);
      })
      .catch(() => {})
      .finally(() => {
        clearTimeout(limit);
        setReady(true);
        refresh(true);
      });
    // Pick up the latest update when the app comes back to the foreground.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => {
      sub.remove();
      clearTimeout(limit);
    };
  }, [refresh, take]);

  const times = kickoffs(snap.season)?.join();
  useEffect(() => {
    const playing = () => AppState.currentState === 'active' && gameTime(times?.split(','));
    // Live scoring: while the app is open during games, pull the current season again.
    const live = setInterval(() => {
      if (!playing()) return;
      const year = yearsOf(files.current)[0];
      if (!year) return;
      const path = `data/${year}.json`;
      getText(path)
        .then((text) => take({ [path]: parseFile(files.current, path, text) }))
        .catch(() => {});
    }, LIVE_POLL);
    // Near-live scores: during games, read the once-a-minute ESPN scores from Supabase.
    const pullScores = () => {
      if (!playing()) return;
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
      sub2.remove();
      clearInterval(live);
      clearInterval(scores);
    };
  }, [times, take]);

  const value = useMemo<League>(() => {
    const season = withLive(snap.season, liveRow);
    const seasons = season && season !== snap.season ? snap.seasons.map((s) => (s === snap.season ? season : s)) : snap.seasons;
    // Each manager's ESPN picture and picked color ride along with him, so every screen gets them.
    const managers: Managers = {};
    for (const [id, m] of Object.entries(snap.managers)) {
      managers[id] = { ...m, logo: snap.season?.teams.find((t) => t.manager === id)?.logo, pick: picks?.[id] };
    }
    const { byYear: allArticles, ...rest } = snap;
    return { ...rest, allArticles: allArticles ?? {}, viewYear: viewYear === season?.season ? null : viewYear, setViewYear, pastYear: null, managers, colorsOn: !!picks, refreshColors, season, seasons, history: historyRows as HistoryRow[], ready, loading, error, refresh };
  }, [snap, picks, liveRow, viewYear, ready, loading, error, refresh, refreshColors]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// Shows whatever is inside with another season's data.
export function InSeason({ year, children }: { year: number; children: ReactNode }) {
  const league = useLeague();
  const past = league.season?.season === year ? undefined : league.seasons.find((s) => s.season === year);
  const value = useMemo(() => (past ? { ...league, season: past, articles: league.allArticles[year] ?? null } : league), [league, past, year]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// Wraps a season's screens (scores, roundups, rosters, draft...) so they show the season someone picked.
// Everything else always shows the current one.
export function viewed<P extends object>(Screen: ComponentType<P>) {
  return function Viewed(props: P) {
    const league = useLeague();
    const past = league.viewYear ? league.seasons.find((s) => s.season === league.viewYear) : undefined;
    const value = useMemo(
      () => (past ? { ...league, season: past, articles: league.allArticles[past.season] ?? null, pastYear: past.season } : league),
      [league, past],
    );
    return (
      <Ctx.Provider value={value}>
        <Screen {...props} />
      </Ctx.Provider>
    );
  };
}

export function useLeague() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLeague outside LeagueProvider');
  return v;
}
