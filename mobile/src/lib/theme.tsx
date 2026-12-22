import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, Platform, StyleSheet, useColorScheme } from 'react-native';

// Black and white. Color only comes from the managers, gold (playoffs, trophies), red (live, urgent)
// and green / red for winning and losing.
export const Palette = {
  light: {
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    text: '#111111',
    muted: '#5E5E5E',
    line: '#D6D6D6',
    row: '#ECECEC',
    edge: '#1F1F1F', // outline around cards and tables
    alt: '#F2F1ED', // every other row in a list
    head: '#111111', // the header row of a table or panel
    onHead: '#FFFFFF',
    onHeadMuted: '#BDBDBD',
    ink: '#111111', // buttons, chosen tabs and chips
    onInk: '#FFFFFF',
    turf: '#111111', // the black feature cards, dark in both themes
    turfEdge: 'transparent',
    onTurf: '#FFFFFF',
    onTurfMuted: '#BDBDBD',
    accent: '#D50A0A', // live and urgent only
    live: '#C81E1E', // the same red as text
    liveSoft: '#FBE9E9',
    champ: '#7A5200', // gold as text
    gold: '#F2C230', // gold as a fill
    goldLine: '#E2B33A',
    goldSoft: '#FFF9E6',
    up: '#13773A',
    down: '#C81E1E',
  },
  // The same structure as light: outlined cards, striped rows and a header bar that stands out.
  dark: {
    bg: '#0F0F0F',
    surface: '#171717',
    text: '#F2F2F2',
    muted: '#ADADAD',
    line: '#363636',
    row: '#303030',
    edge: '#6E6E6E',
    alt: '#222222',
    head: '#CDCDCD',
    onHead: '#111111',
    onHeadMuted: '#484848',
    ink: '#F5F5F5',
    onInk: '#111111',
    turf: '#262626',
    turfEdge: '#6E6E6E',
    onTurf: '#FFFFFF',
    onTurfMuted: '#BDBDBD',
    accent: '#D50A0A',
    live: '#FF6B6A',
    liveSoft: '#3A1A1A',
    champ: '#F5B82E',
    gold: '#F5B82E',
    goldLine: '#D9A32B',
    goldSoft: '#211A0B',
    up: '#4ADE80',
    down: '#FF6B6A',
  },
} as const;

export type Colors = { [K in keyof typeof Palette.light]: string };
export type AppearanceMode = 'system' | 'light' | 'dark';
export type Scheme = 'light' | 'dark';

// Light / dark / follow the phone, chosen in Settings and kept on the phone.
const MODE_KEY = 'appearance-mode';
type ThemeState = { loaded: boolean; mode: AppearanceMode; scheme: Scheme; setMode: (m: AppearanceMode) => void };
const Ctx = createContext<ThemeState | null>(null);

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<AppearanceMode>('system');
  const [loaded, setLoaded] = useState(false); // the saved choice has been read
  const system = useColorScheme();

  const apply = (m: AppearanceMode) => {
    // Also tells iOS, so native pieces (keyboard, switches, alerts) match.
    if (Platform.OS !== 'web') Appearance.setColorScheme(m === 'system' ? 'auto' : m);
  };

  useEffect(() => {
    AsyncStorage.getItem(MODE_KEY)
      .then((v) => {
        if (v === 'light' || v === 'dark' || v === 'system') {
          setModeState(v);
          apply(v);
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const setMode = useCallback((m: AppearanceMode) => {
    setModeState(m);
    apply(m);
    AsyncStorage.setItem(MODE_KEY, m).catch(() => {});
  }, []);

  const scheme: Scheme = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;
  const value = useMemo(() => ({ loaded, mode, scheme, setMode }), [loaded, mode, scheme, setMode]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useThemeMode(): ThemeState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useThemeMode outside ThemeModeProvider');
  return v;
}

export function useScheme(): Scheme {
  return useThemeMode().scheme;
}

export function useColors(): Colors {
  return Palette[useScheme()];
}

// Alternating rows inside a Card: spread stripe(i) into each row's style. It runs to the card's edges.
export function useStripes(pad: number = Space.lg) {
  const c = useColors();
  return (i: number) =>
    ({
      backgroundColor: i % 2 ? c.alt : c.surface,
      marginHorizontal: -pad,
      paddingHorizontal: pad,
      borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
      borderTopColor: c.line,
    }) as const;
}

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 32 } as const;
export const Radius = { sm: 9, md: 12, lg: 18, xl: 22 } as const;

// Bricolage Grotesque for the league's name, titles, headings and big numbers, Inter for everything else (components/ui.tsx says which
// is which). On iOS each weight is its own font file, so the weight picks the family.
export const Fonts = {
  display: { 500: 'BricolageGrotesque_500Medium', 600: 'BricolageGrotesque_600SemiBold', 700: 'BricolageGrotesque_700Bold' },
  body: { 400: 'Inter_400Regular', 500: 'Inter_500Medium', 600: 'Inter_600SemiBold', 700: 'Inter_700Bold' },
} as const;

export function fontFor(family: 'display' | 'body', weight?: string | number): string {
  const w = Number(weight ?? (family === 'display' ? 700 : 400)) || 400;
  if (family === 'display') return w >= 700 ? Fonts.display[700] : w >= 600 ? Fonts.display[600] : Fonts.display[500];
  return w >= 700 ? Fonts.body[700] : w >= 600 ? Fonts.body[600] : w >= 500 ? Fonts.body[500] : Fonts.body[400];
}

// Black or white text, whichever reads better on a color.
export function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const l = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return l > 0.4 ? '#1A1300' : '#FFFFFF';
}
