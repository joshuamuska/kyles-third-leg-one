import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { Animated, Appearance, Image, StyleSheet } from 'react-native';

import { useThemeMode } from '@/lib/theme';

const HOLD = 1600; // how long the name stays up on every fresh open
const IMAGES = {
  light: require('../../assets/images/splash-light.png'),
  dark: require('../../assets/images/splash-dark.png'),
};
// iOS draws its launch screen from the phone's own setting, before any of the app has run.
const PHONE = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';

// The loading screen, held for a moment on every fresh open so it never just flashes by. It starts as
// an exact copy of iOS's launch screen, so the hand-off can't be seen, and if the app is set to the
// other theme it fades across instead of jumping. Then it fades out to a finished Home.
export function Intro({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const { scheme, loaded } = useThemeMode();
  const [shown, setShown] = useState(false);
  const [held, setHeld] = useState(false);
  const [gone, setGone] = useState(false);
  const [other] = useState(() => new Animated.Value(0));
  const [all] = useState(() => new Animated.Value(1));
  const started = useRef(false);

  const start = () => {
    if (started.current) return;
    started.current = true;
    SplashScreen.hideAsync().catch(() => {});
    setShown(true);
  };
  useEffect(() => {
    const t = setTimeout(start, 1500); // in case the picture never reports that it's drawn
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setHeld(true), HOLD);
    return () => clearTimeout(t);
  }, [shown]);
  useEffect(() => {
    if (!shown || !loaded) return;
    Animated.timing(other, { toValue: scheme === PHONE ? 0 : 1, duration: 350, useNativeDriver: true }).start();
  }, [shown, loaded, scheme, other]);
  useEffect(() => {
    if (!held || !ready) return;
    Animated.timing(all, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => {
      setGone(true);
      onDone();
    });
  }, [held, ready, all, onDone]);

  if (gone) return null;
  const fill = [StyleSheet.absoluteFill, { width: '100%', height: '100%' }] as const;
  return (
    <Animated.View
      accessible
      accessibilityLabel="Kyle’s 3rd Leg"
      style={[StyleSheet.absoluteFill, { opacity: all, zIndex: 10, backgroundColor: PHONE === 'dark' ? '#0F0F0F' : '#FFFFFF' }]}>
      <Image source={IMAGES[PHONE]} resizeMode="cover" fadeDuration={0} onLoadEnd={start} style={fill} />
      <Animated.Image source={IMAGES[PHONE === 'dark' ? 'light' : 'dark']} resizeMode="cover" fadeDuration={0} style={[fill, { opacity: other }]} />
    </Animated.View>
  );
}
