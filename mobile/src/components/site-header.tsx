import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T, YardLines } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { fontFor, Palette, Space } from '@/lib/theme';

// The website's header, on each of the five tab pages: a strip of navy turf with the league name.
// Navigation lives in the tab bar at the bottom; the gear opens Settings.
export type Section = 'home' | 'team' | 'live' | 'league' | 'forum';

const P = Palette.dark;
const FADED = 'rgba(243,245,239,0.75)';

export function goSection(path: string) {
  // Jumps to a tab, or opens a page on top of the current tab with a back button.
  router.navigate(path as never);
}

export function SiteHeader({ title }: { active?: Section; title?: string }) {
  const insets = useSafeAreaInsets();
  const { managers } = useLeague();
  const me = useMe();
  const commissioner = Object.values(managers).find((m) => m.role === 'Commissioner');

  return (
    <View
      style={{
        backgroundColor: P.turf,
        backgroundImage: `linear-gradient(180deg, ${P.turf}, ${P.turfDeep})`,
        paddingTop: insets.top + Space.md,
        paddingBottom: Space.lg,
        overflow: 'hidden',
      }}>
      <YardLines />
      <View style={{ paddingHorizontal: Space.xl, flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          {title ? (
            <Text
              style={{
                fontFamily: fontFor('body', 700),
                fontSize: 13,
                letterSpacing: 1.6,
                textTransform: 'uppercase',
                color: FADED,
                marginTop: 4,
                marginBottom: 8,
              }}>
              Kyle’s 3rd Leg
            </Text>
          ) : (
            <Text style={{ fontFamily: fontFor('display', 900), fontSize: 44, lineHeight: 50, color: P.onTurf }}>Kyle’s 3rd Leg</Text>
          )}
          {title ? (
            <Text style={{ fontFamily: fontFor('display', 900), fontSize: 44, lineHeight: 50, color: P.onTurf }}>{title}</Text>
          ) : (
            <View style={{ marginTop: 6 }}>
              <T color={FADED}>Established 2018</T>
              {commissioner ? (
                <T color={FADED} numberOfLines={1}>
                  Commissioner: {commissioner.full || commissioner.name}
                </T>
              ) : null}
            </View>
          )}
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

    </View>
  );
}
