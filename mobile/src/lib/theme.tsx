import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';

// The website's palette (the :root variables at the top of index.html), light and dark.
export const Palette = {
  light: {
    bg: '#F1F4EE',
    surface: '#FFFFFF',
    text: '#141C2B',
    muted: '#535E70',
    line: '#D5DCD1',
    row: '#EBF0E7',
    turf: '#013369',
    turfDeep: '#00234A',
    onTurf: '#F3F5EF',
    accent: '#D50A0A',
    accentText: '#B0080A',
    accentSoft: '#FBE1E1',
    champ: '#B8860B',
    up: '#13773A',
    down: '#B0080A',
  },
  dark: {
    bg: '#0A1628',
    surface: '#112139',
    text: '#E8EDF5',
    muted: '#A3B1C6',
    line: '#263A5A',
    row: '#162A47',
    turf: '#013369',
    turfDeep: '#00234A',
    onTurf: '#F3F5EF',
    accent: '#E8302F',
    accentText: '#FF7A78',
    accentSoft: '#3F1A22',
    champ: '#F2C230',
    up: '#5CD08F',
    down: '#FF7A78',
  },
} as const;

export type Colors = { [K in keyof typeof Palette.light]: string };
export type AppearanceMode = 'system' | 'light' | 'dark';
export type Scheme = 'light' | 'dark';

// Light / dark / follow the phone, chosen in Settings and kept on the phone.
const MODE_KEY = 'appearance-mode';
type ThemeState = { mode: AppearanceMode; scheme: Scheme; setMode: (m: AppearanceMode) => void };
const Ctx = createContext<ThemeState | null>(null);

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<AppearanceMode>('system');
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
      .catch(() => {});
  }, []);

  const setMode = useCallback((m: AppearanceMode) => {
    setModeState(m);
    apply(m);
    AsyncStorage.setItem(MODE_KEY, m).catch(() => {});
  }, []);

  const scheme: Scheme = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;
  const value = useMemo(() => ({ mode, scheme, setMode }), [mode, scheme, setMode]);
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

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 32 } as const;
export const Radius = { sm: 8, md: 10, lg: 12 } as const;

// The site's fonts: Big Shoulders Display for headlines and big numbers, Barlow for everything else.
// On iOS each weight is its own font file, so the weight picks the family.
export const Fonts = {
  display: { 700: 'BigShouldersDisplay_700Bold', 800: 'BigShouldersDisplay_800ExtraBold', 900: 'BigShouldersDisplay_900Black' },
  body: { 400: 'Barlow_400Regular', 500: 'Barlow_500Medium', 600: 'Barlow_600SemiBold', 700: 'Barlow_700Bold', 800: 'Barlow_800ExtraBold' },
} as const;

export function fontFor(family: 'display' | 'body', weight?: string | number): string {
  const w = Number(weight ?? (family === 'display' ? 800 : 400)) || 400;
  if (family === 'display') return w >= 900 ? Fonts.display[900] : w >= 800 ? Fonts.display[800] : Fonts.display[700];
  return w >= 800 ? Fonts.body[800] : w >= 700 ? Fonts.body[700] : w >= 600 ? Fonts.body[600] : w >= 500 ? Fonts.body[500] : Fonts.body[400];
}
