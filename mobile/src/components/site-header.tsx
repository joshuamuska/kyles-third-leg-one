import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo, T } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { Space, useColors } from '@/lib/theme';

// The top of each tab: the league's name on Home, the page's title on the others.
export type Section = 'home' | 'team' | 'live' | 'league' | 'forum';

export function goSection(path: string) {
  // Jumps to a tab, or opens a page on top of the current tab with a back button.
  router.navigate(path as never);
}

// The logo, top right on every page: it opens Settings. A red dot means nobody's signed in yet.
export function SettingsLogo({ plain }: { plain?: boolean }) {
  const me = useMe();
  const c = useColors();
  const size = plain ? 36 : 46;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={me.id ? 'Settings' : 'Settings, sign in'}
      onPress={() => router.push('/settings')}
      hitSlop={8}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: plain ? 'transparent' : c.row,
        opacity: pressed ? 0.6 : 1,
      })}>
      <Logo size={plain ? 20 : 23} />
      {!me.id ? (
        <View style={{ position: 'absolute', top: plain ? 2 : 6, right: plain ? 2 : 6, width: 9, height: 9, borderRadius: 5, backgroundColor: c.accent }} />
      ) : null}
    </Pressable>
  );
}

export function SiteHeader({ title, kicker, left, sub }: { active?: Section; title?: string; kicker?: string; left?: ReactNode; sub?: string }) {
  const insets = useSafeAreaInsets();
  const { managers } = useLeague();
  const c = useColors();
  const commissioner = Object.values(managers).find((m) => m.role === 'Commissioner');
  const wrap = {
    paddingTop: insets.top + Space.md,
    paddingBottom: Space.md,
    paddingHorizontal: Space.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
  } as const;

  if (title)
    return (
      <View style={wrap}>
        {left}
        <View style={{ flex: 1 }}>
          {kicker ? (
            <T kind="kicker" color={c.champ}>
              {kicker}
            </T>
          ) : null}
          <T kind="title" numberOfLines={1} adjustsFontSizeToFit style={left ? { fontSize: 32, lineHeight: 40 } : undefined} accessibilityRole="header">
            {title}
          </T>
          {sub ? (
            <T kind="small" muted numberOfLines={1} style={{ fontSize: 13.5 }}>
              {sub}
            </T>
          ) : null}
        </View>
        <SettingsLogo />
      </View>
    );

  return (
    <View style={wrap}>
      <View style={{ flex: 1, gap: 2 }}>
        <T kind="title" numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
          Kyle’s 3rd Leg
        </T>
        <T kind="small" muted numberOfLines={1}>
          Established 2018{commissioner ? ` · Commissioner: ${commissioner.full || commissioner.name}` : ''}
        </T>
      </View>
      <SettingsLogo />
    </View>
  );
}
