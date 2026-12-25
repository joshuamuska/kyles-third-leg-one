import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { gameTime, kickoffs, useLeague } from '@/lib/league';

// True in test builds only (the "redesign" update channel), never in the league's app.
export const TEST_BUILD = __DEV__ || Platform.OS === 'web' || Updates.channel === 'redesign';

// Test builds can show the live ticker outside game time, from Settings.
const KEY = 'preview-ticker';
let on = false;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const set = (v: boolean) => {
  on = v;
  listeners.forEach((fn) => fn());
};
if (TEST_BUILD)
  AsyncStorage.getItem(KEY)
    .then((v) => v === '1' && set(true))
    .catch(() => {});

export function setTickerPreview(v: boolean) {
  set(v);
  AsyncStorage.setItem(KEY, v ? '1' : '0').catch(() => {});
}
export const useTickerPreview = () => useSyncExternalStore(subscribe, () => TEST_BUILD && on, () => false);

// Whether NFL games are on, checked twice a minute so the ticker comes and goes by itself.
export function useGameTime(): boolean {
  const { season } = useLeague();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30 * 1000);
    return () => clearInterval(t);
  }, []);
  return gameTime(kickoffs(season), now);
}
