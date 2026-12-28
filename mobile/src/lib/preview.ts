import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { gameTime, kickoffs, useLeague } from '@/lib/league';

// True in test builds only (the "redesign" update channel), never in the league's app.
export const TEST_BUILD = __DEV__ || Platform.OS === 'web' || Updates.channel === 'redesign';

// Switches for test builds, in Settings, kept on the phone.
function testSwitch(key: string) {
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
    AsyncStorage.getItem(key)
      .then((v) => v === '1' && set(true))
      .catch(() => {});
  return {
    subscribe,
    get: () => TEST_BUILD && on,
    save: (v: boolean) => {
      set(v);
      AsyncStorage.setItem(key, v ? '1' : '0').catch(() => {});
    },
  };
}
const off = () => false;

// Shows the live ticker outside game time.
const ticker = testSwitch('preview-ticker');
export const setTickerPreview = ticker.save;
export const useTickerPreview = () => useSyncExternalStore(ticker.subscribe, ticker.get, off);

// Shows the offseason Home during the season.
const offseason = testSwitch('preview-offseason');
export const setOffseasonPreview = offseason.save;
export const useOffseasonPreview = () => useSyncExternalStore(offseason.subscribe, offseason.get, off);

// Adds made-up points to the game card, to see scores roll. Never kept: it's off again on the next open.
let demoOn = false;
const demoListeners = new Set<() => void>();
export const setScoreDemo = (v: boolean) => {
  demoOn = v;
  demoListeners.forEach((fn) => fn());
};
const subscribeDemo = (fn: () => void) => {
  demoListeners.add(fn);
  return () => void demoListeners.delete(fn);
};
export const useScoreDemo = () => useSyncExternalStore(subscribeDemo, () => TEST_BUILD && demoOn, off);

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
