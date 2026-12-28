import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/components/ui';
import { managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { EASE_OUT, useIntroDone } from '@/lib/motion';
import { useColors, useScheme } from '@/lib/theme';
import type { HistoryRow } from '@/lib/types';

const KEY = 'champ-shown'; // the last season whose champ has played on this phone
const STAY = 3800;
const W = 250;
const unroll = { from: { transform: [{ translateY: '-100%' as const }] }, to: { transform: [{ translateY: '0%' as const }] } };
const appear = { from: { opacity: 0 }, to: { opacity: 1 } };

// Once per season, the first time Home opens after the title is settled: the new banner unrolls from
// its rod on a full screen, then Home. A tap skips it. `test` plays it without marking it as shown.
export function ChampMoment({ row, test }: { row: HistoryRow; test?: boolean }) {
  const focused = useIsFocused();
  const intro = useIntroDone();
  const [last, setLast] = useState<number | null>(null);
  const [closed, setClosed] = useState(false);
  const open = focused && intro && !closed && (!!test || (last != null && last < row.year));

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((y) => setLast(Number(y ?? 0)))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (open && !test) AsyncStorage.setItem(KEY, String(row.year)).catch(() => {});
  }, [open, row.year, test]);

  const close = useCallback(() => setClosed(true), []);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      {open ? <Scene row={row} onDone={close} /> : null}
    </Modal>
  );
}

function Scene({ row, onDone }: { row: HistoryRow; onDone: () => void }) {
  const { managers } = useLeague();
  const c = useColors();
  const dark = useScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [top, cloth] = dark ? ['#F2C84B', '#DFA526'] : ['#F9D65C', '#EDB521'];
  const name = managerName(managers, row.id, row.id);

  useEffect(() => {
    const t = setTimeout(onDone, STAY);
    return () => clearTimeout(t);
  }, [onDone]);

  const cut = (left: boolean) => (
    <View
      style={{
        width: 0,
        height: 0,
        borderTopWidth: 38,
        borderTopColor: cloth,
        ...(left ? { borderRightWidth: W / 2, borderRightColor: 'transparent' } : { borderLeftWidth: W / 2, borderLeftColor: 'transparent' }),
      }}
    />
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name} wins it all. ${row.year} champion.`}
      accessibilityHint="Closes"
      onPress={onDone}
      style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: W + 44, height: 11, borderRadius: 6, backgroundColor: dark ? '#8A5F12' : '#111111' }} />
        {/* The cloth slides down from behind the rod. */}
        <View style={{ overflow: 'hidden' }}>
          <Animated.View
            style={reduce ? { animationName: appear, animationDuration: 300 } : { animationName: unroll, animationDuration: 1000, animationDelay: 250, animationTimingFunction: EASE_OUT, animationFillMode: 'both' }}>
            <View style={{ width: W, alignItems: 'center', backgroundColor: cloth, backgroundImage: `linear-gradient(180deg, ${top}, ${cloth})`, paddingTop: 44, paddingBottom: 30, gap: 8 }}>
              <T kind="display" color="#1A1300" maxFontSizeMultiplier={1.2} style={{ fontSize: 40 }}>
                {row.year}
              </T>
              <T kind="display" color="#1A1300" maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 40, paddingHorizontal: 16 }}>
                {name}
              </T>
              <T color="#4A3500" maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ fontSize: 17, paddingHorizontal: 12 }}>
                {row.team}
              </T>
              <T color="#4A3500" maxFontSizeMultiplier={1.2} style={{ fontSize: 17, fontWeight: '600' }}>
                {row.w}-{row.l}
              </T>
            </View>
            <View style={{ flexDirection: 'row' }}>
              {cut(true)}
              {cut(false)}
            </View>
          </Animated.View>
        </View>
        <Animated.View style={{ marginTop: 36, animationName: appear, animationDuration: 400, animationDelay: reduce ? 0 : 1100, animationFillMode: 'both' }}>
          <T kind="title">Wins it all</T>
        </Animated.View>
      </View>
    </Pressable>
  );
}
