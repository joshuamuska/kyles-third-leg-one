import { useSyncExternalStore } from 'react';
import { cubicBezier } from 'react-native-reanimated';

// A strong ease-out, for everything that arrives or settles.
export const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);
// For something already on screen moving to a new place (a score rolling, a bar sliding).
export const EASE_MOVE = cubicBezier(0.77, 0, 0.175, 1);

// True once the loading screen starts to fade, so nothing plays underneath it.
let done = false;
const listeners = new Set<() => void>();
export function finishIntro() {
  done = true;
  listeners.forEach((fn) => fn());
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const useIntroDone = () => useSyncExternalStore(subscribe, () => done, () => false);
