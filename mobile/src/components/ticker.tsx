import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { f2, managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useGameTime, useTickerPreview } from '@/lib/preview';
import { fontFor, useColors } from '@/lib/theme';
import type { Matchup, Side } from '@/lib/types';

const SPEED = 42; // points of width per second

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

// The red score ticker above the tab bar, on every tab, only while games are on. It scrolls by
// itself, stops while it's touched, and opens a game when tapped. With Reduce Motion on it stays
// still and can be swiped instead.
export function Ticker() {
  const { season, managers } = useLeague();
  const c = useColors();
  const playing = useGameTime();
  const preview = useTickerPreview();
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const [x] = useState(() => new Animated.Value(0));
  const at = useRef(0);

  const week = season?.weeks.find((w) => w.week === season.currentWeek);
  const games = (week?.matchups ?? []).filter((m): m is Matchup & { away: Side } => !!m.away && (preview || !m.final));
  const show = games.length > 0 && (playing || preview);

  // Runs from wherever it is to the end of one copy, then loops.
  const run = () => {
    if (!width || reduce) return;
    const step = (from: number) =>
      Animated.timing(x, {
        toValue: -width,
        duration: ((width + from) / SPEED) * 1000,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
        isInteraction: false,
      }).start(({ finished }) => {
        if (!finished) return;
        x.setValue(0);
        step(0);
      });
    step(at.current);
  };
  const pause = () => x.stopAnimation((v) => (at.current = v));

  useEffect(() => {
    if (!show || !width || reduce) return;
    at.current = 0;
    x.setValue(0);
    run();
    return () => x.stopAnimation();
    // Restarts only when the strip appears or its width changes (scores ticking over keep scrolling).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, width, reduce]);

  if (!show) return null;

  const text = { fontFamily: fontFor('display', 600), fontSize: 14.5, letterSpacing: 0.8, color: '#FFFFFF' } as const;
  const name = (s: Side) => managerName(managers, s.manager, s.name).toUpperCase();
  const strip = (copy: number) => (
    <View key={copy} style={{ flexDirection: 'row' }} onLayout={copy ? undefined : (e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
      {games.map((m) => {
        const [a, b] = m.home.score >= m.away.score ? [m.home, m.away] : [m.away, m.home];
        return (
          <Pressable
            key={m.key}
            accessible={!copy}
            accessibilityRole="button"
            accessibilityLabel={`${name(a)} ${f2(a.score)}, ${name(b)} ${f2(b.score)}. Open game.`}
            onPressIn={pause}
            onPressOut={run}
            onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: m.key } })}
            style={{ height: 38, flexDirection: 'row', alignItems: 'center', paddingLeft: 14 }}>
            <Text allowFontScaling={false} style={text}>
              {name(a)} {f2(a.score)}
              <Text style={{ color: 'rgba(255,255,255,0.8)' }}>
                {'  '}
                {name(b)} {f2(b.score)}
              </Text>
            </Text>
            <View style={{ width: 1, height: 14, backgroundColor: 'rgba(255,255,255,0.45)', marginLeft: 14 }} />
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View style={{ height: 38, flexDirection: 'row', alignItems: 'center', backgroundColor: c.accent, overflow: 'hidden' }}>
      <View style={{ flex: 1, height: 38, overflow: 'hidden', marginLeft: 58 }}>
        {reduce ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {strip(0)}
          </ScrollView>
        ) : (
          // Two copies end to end, so the loop has no gap (three if the games don't fill the screen).
          <Animated.View style={{ position: 'absolute', flexDirection: 'row', transform: [{ translateX: x }] }}>
            {[0, 1, 2].map(strip)}
          </Animated.View>
        )}
      </View>
      <View
        style={{ position: 'absolute', left: 0, top: 0, bottom: 0, paddingLeft: 12, paddingRight: 8, justifyContent: 'center', backgroundColor: c.accent }}>
        <Text
          allowFontScaling={false}
          style={{ ...text, fontFamily: fontFor('display', 700), fontSize: 13, lineHeight: 18, color: c.accent, backgroundColor: '#FFFFFF', paddingHorizontal: 6, borderRadius: 4, overflow: 'hidden' }}>
          LIVE
        </Text>
      </View>
    </View>
  );
}
