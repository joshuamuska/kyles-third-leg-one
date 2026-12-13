import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useRef } from 'react';
import { Pressable, ScrollView, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T, YardLines } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { fontFor, Palette, Space } from '@/lib/theme';

// The website's header, on every main page: a strip of navy turf with the league name, and the
// same sections as the site's nav in a row you scroll sideways. The gear opens Settings.
export type Section =
  | 'home'
  | 'team'
  | 'articles'
  | 'rankings'
  | 'seasons'
  | 'managers'
  | 'ledger'
  | 'live'
  | 'rosters'
  | 'rules'
  | 'forum';

export const SECTIONS: { key: Section; label: string; path: string }[] = [
  { key: 'home', label: 'Home', path: '/' },
  { key: 'team', label: 'My team', path: '/team' },
  { key: 'articles', label: 'Articles', path: '/articles' },
  { key: 'rankings', label: 'Power rankings', path: '/rankings' },
  { key: 'seasons', label: 'Seasons', path: '/seasons' },
  { key: 'managers', label: 'Managers', path: '/managers' },
  { key: 'ledger', label: 'Ledger', path: '/ledger' },
  { key: 'live', label: 'This season', path: '/live' },
  { key: 'rosters', label: 'Rosters', path: '/rosters' },
  { key: 'rules', label: 'Rules', path: '/rules' },
  { key: 'forum', label: 'Forum', path: '/forum' },
];

const P = Palette.dark;
const FADED = 'rgba(243,245,239,0.75)';

export function goSection(path: string) {
  // Sections replace each other like the site's pages, rather than stacking up behind a back button.
  router.replace(path as never);
}

export function SiteHeader({ active }: { active: Section }) {
  const insets = useSafeAreaInsets();
  const { managers } = useLeague();
  const me = useMe();
  const scroller = useRef<ScrollViewInstance>(null);
  const offsets = useRef<Record<string, number>>({});
  const commissioner = Object.values(managers).find((m) => m.role === 'Commissioner');

  return (
    <View
      style={{
        backgroundColor: P.turf,
        backgroundImage: `linear-gradient(180deg, ${P.turf}, ${P.turfDeep})`,
        paddingTop: insets.top + Space.lg,
        overflow: 'hidden',
      }}>
      <YardLines />
      <View style={{ paddingHorizontal: Space.xl, flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fontFor('display', 900), fontSize: 50, lineHeight: 48, color: P.onTurf }}>
            Kyle’s 3rd Leg
          </Text>
          <T style={{ marginTop: 8 }} color={FADED}>
            Established: 2018
          </T>
          {commissioner ? <T color={FADED}>Commissioner: {commissioner.full || commissioner.name}</T> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          onPress={() => router.push('/settings')}
          hitSlop={12}
          style={({ pressed }) => ({
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(255,255,255,0.1)',
            opacity: pressed ? 0.6 : 1,
            marginTop: 4,
          })}>
          <SymbolView
            name="gearshape.fill"
            size={20}
            tintColor={P.onTurf}
            fallback={<Text style={{ color: P.onTurf, fontSize: 20 }}>⚙︎</Text>}
          />
          {!me.id ? (
            <View
              style={{
                position: 'absolute',
                top: 6,
                right: 6,
                width: 9,
                height: 9,
                borderRadius: 5,
                backgroundColor: P.accent,
              }}
            />
          ) : null}
        </Pressable>
      </View>

      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: Space.md, marginTop: Space.lg }}>
        {SECTIONS.map((s) => {
          const on = s.key === active;
          return (
            <Pressable
              key={s.key}
              onLayout={(e) => {
                offsets.current[s.key] = e.nativeEvent.layout.x;
                if (on) scroller.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 90), animated: false });
              }}
              onPress={() => !on && goSection(s.path)}
              style={{
                paddingHorizontal: 12,
                paddingTop: 12,
                paddingBottom: 12,
                borderBottomWidth: 3,
                borderBottomColor: on ? P.accent : 'transparent',
              }}>
              <T style={{ fontWeight: '600', fontSize: 16 }} color={on ? P.onTurf : FADED}>
                {s.label}
              </T>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
