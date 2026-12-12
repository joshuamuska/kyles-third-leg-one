import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { SITE_URL } from '@/lib/config';
import { initials, managerColor, playerImage } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Radius, Space, useColors } from '@/lib/theme';
import type { Player } from '@/lib/types';

// Small building blocks shared by every screen.

type TProps = TextProps & {
  kind?: 'title' | 'h2' | 'h3' | 'body' | 'small' | 'kicker' | 'num';
  muted?: boolean;
  color?: string;
};
export function T({ kind = 'body', muted, color, style, ...rest }: TProps) {
  const c = useColors();
  return <Text {...rest} style={[type[kind], { color: color ?? (muted ? c.muted : c.text) }, style]} />;
}

const type = StyleSheet.create({
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  h2: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  h3: { fontSize: 17, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 13, lineHeight: 18 },
  kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  num: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
});

// Scrollable page with pull-to-refresh, used by every screen.
export function Page({
  children,
  title,
  kicker,
  refresh = true,
  onRefresh,
  contentStyle,
}: {
  children: ReactNode;
  title?: string;
  kicker?: string;
  refresh?: boolean;
  // Screens with their own data (the forum) pass their own refresh; the rest reload the league.
  onRefresh?: () => Promise<unknown>;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const league = useLeague();
  const error = onRefresh ? null : league.error;
  // The spinner only shows while someone is pulling down. Background reloads stay invisible:
  // driving it from them left iOS's refresh gap stuck at the top of every screen.
  const [pulling, setPulling] = useState(false);
  const pull = async () => {
    setPulling(true);
    try {
      await (onRefresh ? onRefresh() : league.refresh(true));
    } finally {
      setPulling(false);
    }
  };
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={[
        // The web preview draws the tab bar floating at the top, so leave room for it there.
        { padding: Space.lg, paddingTop: Platform.OS === 'web' ? 96 : Space.lg, paddingBottom: Space.xxl * 2, gap: Space.lg },
        contentStyle,
      ]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      refreshControl={
        refresh ? (
          <RefreshControl refreshing={pulling} onRefresh={pull} />
        ) : undefined
      }>
      {(kicker || title) && (
        <View style={{ gap: 2 }}>
          {kicker ? <T kind="kicker" color={c.accentText}>{kicker}</T> : null}
          {title ? <T kind="title">{title}</T> : null}
        </View>
      )}
      {error ? <Note tone="warn">{error}</Note> : null}
      {children}
    </ScrollView>
  );
}

export function Card({
  children,
  style,
  onPress,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  const c = useColors();
  const base = [
    {
      backgroundColor: c.surface,
      borderRadius: Radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.line,
      padding: Space.lg,
      gap: Space.sm,
    },
    style,
  ];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.7 }]}>
      {children}
    </Pressable>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: Space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <T kind="h2">{title}</T>
        {action}
      </View>
      {children}
    </View>
  );
}

export function Note({ children, tone }: { children: ReactNode; tone?: 'warn' }) {
  const c = useColors();
  return (
    <View
      style={{
        backgroundColor: tone === 'warn' ? c.accentSoft : c.row,
        borderRadius: Radius.md,
        padding: Space.md,
      }}>
      <T kind="small" color={tone === 'warn' ? c.accentText : c.muted}>
        {children}
      </T>
    </View>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  const c = useColors();
  return (
    <View style={{ padding: Space.xxl, alignItems: 'center', gap: Space.sm }}>
      <ActivityIndicator color={c.muted} />
      <T kind="small" muted>
        {label}
      </T>
    </View>
  );
}

export function Empty({ title, body }: { title: string; body?: string }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: Space.xxl }}>
      <T kind="h3">{title}</T>
      {body ? (
        <T kind="small" muted style={{ textAlign: 'center' }}>
          {body}
        </T>
      ) : null}
    </Card>
  );
}

export function Button({
  label,
  onPress,
  disabled,
  kind = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  kind?: 'primary' | 'plain';
}) {
  const c = useColors();
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: primary ? c.accent : 'transparent',
        borderRadius: Radius.md,
        paddingVertical: Space.md,
        paddingHorizontal: Space.lg,
        alignItems: 'center',
        opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
        borderWidth: primary ? 0 : StyleSheet.hairlineWidth,
        borderColor: c.line,
      })}>
      <T kind="h3" color={primary ? '#FFFFFF' : c.text}>
        {label}
      </T>
    </Pressable>
  );
}

// A row inside a card that opens something; the chevron says so.
export function LinkRow({ label, detail, onPress }: { label: string; detail?: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: Space.md,
        gap: Space.sm,
        opacity: pressed ? 0.6 : 1,
      })}>
      <T style={{ flex: 1 }}>{label}</T>
      {detail ? (
        <T kind="small" muted>
          {detail}
        </T>
      ) : null}
      <T muted>›</T>
    </Pressable>
  );
}

export function Divider() {
  const c = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />;
}

// Manager photo from the website, or their initials on their color.
export function Avatar({ id, size = 36 }: { id: string | null | undefined; size?: number }) {
  const { managers } = useLeague();
  const m = id ? managers[id] : undefined;
  const bg = managerColor(managers, id);
  const circle: ViewStyle = { width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: bg };
  return (
    <View style={[circle, { alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.38 }}>{m ? initials(m.full || m.name) : '?'}</Text>
      {m?.photo ? (
        <Image
          source={{ uri: `${SITE_URL}${m.photo}` }}
          style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]}
          contentFit="cover"
          transition={150}
        />
      ) : null}
    </View>
  );
}

export function PlayerImage({ p, size = 32 }: { p: Pick<Player, 'id' | 'pos' | 'nfl'>; size?: number }) {
  const c = useColors();
  const uri = playerImage(p);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.row, overflow: 'hidden' }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" /> : null}
    </View>
  );
}

export function Pill({ label, color, style }: { label: string; color?: string; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return (
    <Text
      style={[
        {
          fontSize: 11,
          fontWeight: '800',
          color: '#fff',
          backgroundColor: color ?? c.turf,
          paddingHorizontal: 6,
          paddingVertical: 2,
          borderRadius: 6,
          overflow: 'hidden',
          letterSpacing: 0.5,
        },
        style,
      ]}>
      {label}
    </Text>
  );
}

// Two or three options side by side, like iOS's segmented control.
export function Segments<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
}) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.row, borderRadius: Radius.md, padding: 3 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            style={{
              flex: 1,
              paddingVertical: 7,
              borderRadius: Radius.sm + 1,
              alignItems: 'center',
              backgroundColor: on ? c.surface : 'transparent',
            }}>
            <T kind="small" style={{ fontWeight: on ? '700' : '500' }}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
