import { router, Stack, useIsFocused } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { artOf, trophyHeight, TrophyPicture } from '@/components/trophy';
import { ROOM, Trophy3D } from '@/components/trophy-3d';
import { Avatar, Empty, Loading, Page, T } from '@/components/ui';
import { managerColor, managerName } from '@/lib/format';
import { tapLight } from '@/lib/haptics';
import { useAllHistory } from '@/lib/history';
import { useLeague } from '@/lib/league';
import { Space, useColors, useScheme } from '@/lib/theme';
import type { HistoryRow, TrophyDef } from '@/lib/types';

// The trophy room: one trophy at a time on the holder's color. Drag the trophy to turn it, swipe anywhere
// else (or tap one along the bottom) for the next, and tap a past winner to put his name on the base.

const FIRST_ESPN_YEAR = 2026; // earlier seasons are the hand-entered final standings

// The same rule as the website's trophyWinner().
function winnerOf(t: TrophyDef, rows: HistoryRow[]): HistoryRow | undefined {
  if (!rows.length) return undefined;
  const p = rows[0].year < FIRST_ESPN_YEAR && t.historicPlace != null ? t.historicPlace : t.place;
  if (p === 'consolation') return rows.filter((r) => !r.po).sort((a, b) => a.place - b.place)[0];
  const place = p === 'last' ? Math.max(...rows.map((r) => r.place)) : p;
  return rows.find((r) => r.place === place);
}

type Case = { t: TrophyDef; wins: HistoryRow[] };

function useCases(): Case[] {
  const { trophies } = useLeague();
  const all = useAllHistory();
  const years = [...new Set(all.map((r) => r.year))].sort((a, b) => b - a);
  return trophies
    .map((t) => ({ t, wins: years.map((y) => winnerOf(t, all.filter((r) => r.year === y))).filter((r): r is HistoryRow => !!r) }))
    .filter((x) => x.wins.length);
}

type Size = { width: number; minHeight: number; top: number; trophy: number };

function TrophyCase({ item, year, onYear, live, turning, size }: { item: Case; year: number; onYear: (y: number) => void; live: boolean; turning: boolean; size: Size }) {
  const { managers } = useLeague();
  const c = useColors();
  const dark = useScheme() === 'dark';
  const win = item.wins.find((w) => w.year === year) ?? item.wins[0];
  const name = managerName(managers, win.id, win.id);
  const color = managerColor(managers, win.id, c);
  return (
    <View
      accessibilityElementsHidden={!live}
      importantForAccessibility={live ? 'auto' : 'no-hide-descendants'}
      style={{ width: size.width, minHeight: size.minHeight, paddingTop: size.top, paddingBottom: Space.lg, alignItems: 'center', backgroundImage: `linear-gradient(180deg, ${color}${dark ? '80' : '4D'}, ${color}00 62%)` }}>
      {/* The live 3D trophy sits on top of this picture and takes over once it's drawn. */}
      <View accessible accessibilityRole="image" accessibilityLabel={`${item.t.name}, ${name} ${win.year}`} style={{ opacity: turning ? 0 : 1 }}>
        <TrophyPicture art={artOf(item.t.art)} width={size.trophy} name={name} year={win.year} />
      </View>
      <T kind="display" accessibilityRole="header" style={{ fontSize: 33, lineHeight: 40, marginTop: Space.md, textAlign: 'center' }}>
        {item.t.name}
      </T>
      {item.t.line ? (
        <T muted style={{ textAlign: 'center', paddingHorizontal: Space.xxl, marginTop: 4 }}>
          {item.t.line}
        </T>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4, marginTop: Space.lg, paddingHorizontal: Space.md }}>
        {item.wins.map((w) => {
          const on = w.year === win.year;
          return (
            <Pressable
              key={w.year}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${w.year}, ${managerName(managers, w.id, w.id)}`}
              onPress={() => onYear(w.year)}
              style={({ pressed }) => ({ alignItems: 'center', gap: 5, width: 64, paddingVertical: 8, borderRadius: 14, backgroundColor: on ? c.ink : 'transparent', opacity: pressed ? 0.6 : 1 })}>
              <Avatar id={w.id} size={42} />
              <T kind="small" color={on ? c.onInk : c.text} maxFontSizeMultiplier={1.2} style={{ fontWeight: '700' }}>
                {w.year}
              </T>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/manager/[id]', params: { id: win.id } })}
        style={({ pressed }) => ({ marginTop: 6, minHeight: 44, justifyContent: 'center', paddingHorizontal: Space.lg, opacity: pressed ? 0.6 : 1 })}>
        <T style={{ textAlign: 'center' }}>
          <T style={{ fontWeight: '700' }}>{name}</T>
          <T muted>
            {'  '}
            {win.team} ›
          </T>
        </T>
      </Pressable>
    </View>
  );
}

const SLIDE = { dampingRatio: 1, duration: 450 };

function Room({ cases }: { cases: Case[] }) {
  const { managers } = useLeague();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const reduce = useReducedMotion();
  const focused = useIsFocused();
  const [at, setAt] = useState(0);
  const [years, setYears] = useState<Record<string, number>>({}); // the winner picked for each trophy
  const [shown, setShown] = useState<string | null>(null); // the trophy the 3D view is showing
  const [greeted, setGreeted] = useState(false); // the first trophy has done its hello spin
  const x = useSharedValue(0); // how far the row of trophies has slid, in pages
  const page = useSharedValue(0); // the page the 3D view belongs to
  const from = useSharedValue(0);
  const scrolled = useSharedValue(0);
  const last = cases.length - 1;
  const bar = 76 + insets.bottom;

  const minHeight = height - bar;
  const trophy = Math.min(width * 0.84, minHeight * 0.42);
  const tall = trophyHeight(trophy);
  const head = insets.top + 56;
  const size: Size = { width, minHeight, trophy, top: head + Math.max(0, (minHeight - head - tall - 290) / 2) };

  const item = cases[Math.min(at, last)];
  const year = years[item.t.id] ?? item.wins[0].year;
  const win = item.wins.find((w) => w.year === year) ?? item.wins[0];

  const onShown = useCallback((id: string | null) => {
    setShown(id);
    if (id) setGreeted(true);
  }, []);
  const change = useCallback(
    (i: number) => {
      if (i === at) return;
      setShown(null);
      page.set(i);
      setAt(i);
    },
    [at, page],
  );
  const go = (i: number) => {
    change(i);
    x.set(reduce ? withTiming(i, { duration: 0 }) : withSpring(i, SLIDE));
  };
  const swipe = usePanGesture({
    activeOffsetX: [-14, 14],
    failOffsetY: [-12, 12],
    hitSlop: { left: -24 }, // leaves the edge for swiping back
    onActivate: () => {
      'worklet';
      from.set(x.get());
    },
    onUpdate: (e) => {
      'worklet';
      const to = from.get() - e.translationX / width;
      // Past either end it drags at a third of the speed.
      x.set(to < 0 ? to / 3 : to > last ? last + (to - last) / 3 : to);
    },
    onDeactivate: (e) => {
      'worklet';
      const near = Math.round(from.get());
      const push = -e.translationX / width - (e.velocityX / width) * 0.2;
      const i = Math.max(0, Math.min(last, near + (push > 0.35 ? 1 : push < -0.35 ? -1 : 0)));
      x.set(withSpring(i, SLIDE));
      scheduleOnRN(change, i);
    },
  });
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: -x.get() * width }] }));
  const onScroll = useAnimatedScrollHandler((e) => {
    scrolled.set(e.contentOffset.y);
  });
  const stage = useAnimatedStyle(() => ({ transform: [{ translateX: (page.get() - x.get()) * width }, { translateY: -scrolled.get() }] }));

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <GestureDetector gesture={swipe}>
        <View style={{ flex: 1, overflow: 'hidden' }}>
          <Animated.ScrollView onScroll={onScroll} contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false}>
            <Animated.View style={[{ flexDirection: 'row', width: width * cases.length }, row]}>
              {cases.map((k, i) => (
                <TrophyCase
                  key={k.t.id}
                  item={k}
                  year={years[k.t.id] ?? k.wins[0].year}
                  onYear={(y) => {
                    // A swipe that starts on a winner isn't a tap on him.
                    if (Math.abs(x.get() - i) > 0.02) return;
                    if (y !== (years[k.t.id] ?? k.wins[0].year)) tapLight();
                    setYears((old) => ({ ...old, [k.t.id]: y }));
                  }}
                  live={i === at}
                  turning={i === at && shown === k.t.id}
                  size={size}
                />
              ))}
            </Animated.View>
          </Animated.ScrollView>
        </View>
      </GestureDetector>
      {/* Outside the swipe area, so dragging the trophy turns it and dragging anywhere else changes it. */}
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents={shown === item.t.id ? 'auto' : 'none'}
        style={[
          { position: 'absolute', left: (width - trophy) / 2 - trophy * ROOM, top: size.top - tall * ROOM, width: trophy * (1 + 2 * ROOM), height: tall * (1 + 2 * ROOM), opacity: shown === item.t.id ? 1 : 0.02 },
          stage,
        ]}>
        <Trophy3D trophy={{ id: item.t.id, art: artOf(item.t.art), name: managerName(managers, win.id, win.id), year: win.year, intro: !greeted, still: reduce }} tilt={focused && !reduce && shown === item.t.id} onShown={onShown} />
      </Animated.View>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, height: bar, paddingTop: 6, paddingBottom: insets.bottom, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.bg }}>
        {cases.map((k, i) => (
          <Pressable
            key={k.t.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: i === at }}
            accessibilityLabel={k.t.name}
            onPress={() => go(i)}
            style={({ pressed }) => ({ width: 60, height: 64, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: i === at ? c.row : 'transparent', opacity: pressed ? 0.6 : 1 })}>
            <TrophyPicture art={artOf(k.t.art)} width={44} />
          </Pressable>
        ))}
      </View>
    </GestureHandlerRootView>
  );
}

export default function Trophies() {
  const league = useLeague();
  const cases = useCases();
  return (
    <>
      {/* iOS 26 swipes back from anywhere on a page, which would fight with turning and swiping the trophies. Only the left edge goes back here. */}
      <Stack.Screen options={{ headerTransparent: true, headerStyle: { backgroundColor: 'transparent' }, title: '', fullScreenGestureEnabled: false }} />
      {cases.length ? <Room cases={cases} /> : <Page>{league.loading ? <Loading /> : <Empty title="Trophies didn’t load" body="Pull down to try again." />}</Page>}
    </>
  );
}
