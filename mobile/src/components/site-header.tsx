import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LeagueName, Logo, T } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { Space, useColors } from '@/lib/theme';

// The top of each tab. Home has the league's name and Settings; the others have their title and the logo.
export type Section = 'home' | 'team' | 'live' | 'league' | 'forum';

export function goSection(path: string) {
  // Jumps to a tab, or opens a page on top of the current tab with a back button.
  router.navigate(path as never);
}

export function SiteHeader({ title, kicker, left, sub }: { active?: Section; title?: string; kicker?: string; left?: ReactNode; sub?: string }) {
  const insets = useSafeAreaInsets();
  const { managers } = useLeague();
  const me = useMe();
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
        <Logo />
      </View>
    );

  return (
    <View style={wrap}>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Logo size={29} />
          <View style={{ flexShrink: 1 }}>
            <LeagueName size={32} />
          </View>
        </View>
        <T kind="small" muted numberOfLines={1}>
          Established 2018{commissioner ? ` · Commissioner: ${commissioner.full || commissioner.name}` : ''}
        </T>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={me.id ? 'Settings' : 'Settings, sign in'}
        onPress={() => router.push('/settings')}
        hitSlop={8}
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.row,
          opacity: pressed ? 0.6 : 1,
        })}>
        <SymbolView name="gearshape.fill" size={20} tintColor={c.text} fallback={<T style={{ fontSize: 20 }}>⚙︎</T>} />
        {!me.id ? (
          <View style={{ position: 'absolute', top: 8, right: 8, width: 9, height: 9, borderRadius: 5, backgroundColor: c.accent }} />
        ) : null}
      </Pressable>
    </View>
  );
}
