import { useColorScheme } from 'react-native';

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

export function useColors(): Colors {
  return Palette[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const Radius = { sm: 8, md: 12, lg: 16 } as const;
