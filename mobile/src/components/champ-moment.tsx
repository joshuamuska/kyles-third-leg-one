import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, BannerRod } from '@/components/cards';
import { TrophyPicture } from '@/components/trophy';
import { T } from '@/components/ui';
import { managerName } from '@/lib/format';
import { tapFirm } from '@/lib/haptics';
import { useLeague } from '@/lib/league';
import { EASE_OUT, useIntroDone } from '@/lib/motion';
import { useColors } from '@/lib/theme';
import type { HistoryRow } from '@/lib/types';

const KEY = 'champ-shown'; // the last season whose champ has played on this phone
const STAY = 5000;
const DROP = 750;
const unroll = { from: { transform: [{ translateY: '-100%' as const }] }, to: { transform: [{ translateY: '0%' as const }] } };
const rise = { from: { opacity: 0, transform: [{ translateY: 90 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };
const appear = { from: { opacity: 0 }, to: { opacity: 1 } };

// Once per season, the first time Home opens after the title is settled: the new banner unrolls from
// its rod on a full screen and the trophy rises under it, then Home. A tap skips it. `test` plays it without marking it as shown.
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
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { height } = useWindowDimensions();
  const name = managerName(managers, row.id, row.id);

  useEffect(() => {
    const t = setTimeout(onDone, STAY);
    const drop = setTimeout(tapFirm, reduce ? 0 : DROP); // felt as the banner reaches the bottom
    return () => {
      clearTimeout(t);
      clearTimeout(drop);
    };
  }, [onDone, reduce]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name} wins it all. ${row.year} champion.`}
      accessibilityHint="Closes"
      onPress={onDone}
      style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View style={{ alignItems: 'center' }}>
        <BannerRod big />
        {/* The cloth slides down from behind the rod. */}
        <View style={{ overflow: 'hidden' }}>
          <Animated.View
            style={reduce ? { animationName: appear, animationDuration: 300 } : { animationName: unroll, animationDuration: 1000, animationDelay: 250, animationTimingFunction: EASE_OUT, animationFillMode: 'both' }}>
            <Banner row={row} big />
          </Animated.View>
        </View>
        {/* Then the trophy rises into place, with his name already on it. */}
        <Animated.View
          style={{ marginTop: 20, alignItems: 'center', gap: 18, animationName: reduce ? appear : rise, animationDuration: reduce ? 300 : 900, animationDelay: reduce ? 0 : 1050, animationTimingFunction: EASE_OUT, animationFillMode: 'both' }}>
          <TrophyPicture art="gold" width={Math.min(270, height * 0.32)} name={name} year={row.year} />
          <T kind="title">Wins it all</T>
        </Animated.View>
      </View>
    </Pressable>
  );
}
