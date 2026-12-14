import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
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
import { initials, playerImage } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { openEspn } from '@/lib/espn';
import { fontFor, Radius, Space, useColors } from '@/lib/theme';
import type { Player } from '@/lib/types';

// Building blocks shared by every screen, styled after the website.

type Kind = 'title' | 'display' | 'h2' | 'h3' | 'body' | 'small' | 'kicker' | 'num';
const KINDS: Record<Kind, { family: 'display' | 'body'; style: TextStyle }> = {
  title: { family: 'display', style: { fontSize: 44, lineHeight: 42, fontWeight: '900' } },
  display: { family: 'display', style: { fontSize: 28, lineHeight: 28, fontWeight: '800' } },
  h2: { family: 'display', style: { fontSize: 32, lineHeight: 32, fontWeight: '800' } },
  h3: { family: 'body', style: { fontSize: 17, lineHeight: 22, fontWeight: '700' } },
  body: { family: 'body', style: { fontSize: 16, lineHeight: 24, fontWeight: '400' } },
  small: { family: 'body', style: { fontSize: 13.5, lineHeight: 19, fontWeight: '400' } },
  kicker: { family: 'body', style: { fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase' } },
  num: { family: 'body', style: { fontSize: 17, lineHeight: 22, fontWeight: '700', fontVariant: ['tabular-nums'] } },
};

type TProps = TextProps & { kind?: Kind; muted?: boolean; color?: string };
export function T({ kind = 'body', muted, color, style, ...rest }: TProps) {
  const c = useColors();
  const k = KINDS[kind];
  const flat = StyleSheet.flatten([k.style, style]) as TextStyle;
  const { fontWeight, ...without } = flat;
  // iOS clips the tops of tall letters (B, numbers) when a line is shorter than the font, so every
  // size gets a minimum line height: the condensed headline font needs less than the body font.
  // (A kind's line height is set for its usual size; a bigger fontSize override needs more.)
  const minRatio = k.family === 'display' ? 1.12 : 1.2;
  if (without.fontSize && (!without.lineHeight || without.lineHeight < without.fontSize * minRatio))
    without.lineHeight = Math.ceil(without.fontSize * minRatio);
  // The weight chooses the font file; passing fontWeight too would make iOS fake a bolder version.
  return (
    <Text
      {...rest}
      style={[without, { fontFamily: fontFor(k.family, fontWeight as string), color: color ?? (muted ? c.muted : c.text) }]}
    />
  );
}

export function Kicker({ label, color }: { label: string; color?: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 18, height: 2.5, backgroundColor: c.accent }} />
      <T kind="kicker" color={color ?? c.accentText}>
        {label}
      </T>
    </View>
  );
}

// Section heading the way the site does it: a red dash and kicker, a big headline, an optional lede.
export function Heading({
  kicker,
  title,
  lede,
  action,
  big,
}: {
  kicker?: string;
  title: string;
  lede?: ReactNode;
  action?: ReactNode;
  big?: boolean;
}) {
  return (
    <View style={{ gap: 6 }}>
      {kicker ? <Kicker label={kicker} /> : null}
      <T kind={big ? 'title' : 'h2'} style={big ? { fontSize: 40, lineHeight: 40 } : undefined}>
        {title}
      </T>
      {lede ? <T muted>{lede}</T> : null}
      {action}
    </View>
  );
}

// "Full power rankings →" style link.
export function More({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <T color={c.accentText} style={{ fontWeight: '700' }} onPress={onPress} suppressHighlighting>
      {label} →
    </T>
  );
}

export const FOOTNOTE =
  'Seasons 2021–2025 were rebuilt by hand from saved league records. Points and matchup stats begin with the 2026 ESPN season.';

// Scrollable page with pull-to-refresh. `header` goes above the padded content (the site header).
export function Page({
  children,
  title,
  kicker,
  lede,
  header,
  refresh = true,
  onRefresh,
  footnote,
  contentStyle,
}: {
  children: ReactNode;
  title?: string;
  kicker?: string;
  lede?: ReactNode;
  header?: ReactNode;
  refresh?: boolean;
  // Screens with their own data (the forum) pass their own refresh; the rest reload the league.
  onRefresh?: () => Promise<unknown>;
  footnote?: boolean;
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
      contentContainerStyle={{ paddingBottom: Space.xxl * 2 }}
      contentInsetAdjustmentBehavior={header ? 'never' : 'automatic'}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      refreshControl={
        refresh ? <RefreshControl refreshing={pulling} onRefresh={pull} tintColor={header ? c.onTurf : undefined} /> : undefined
      }>
      {header}
      <View style={[{ padding: Space.xl, gap: Space.xxl }, contentStyle]}>
        {kicker || title ? <Heading kicker={kicker} title={title ?? ''} lede={lede} big /> : null}
        {error ? <Note tone="warn">{error}</Note> : null}
        {children}
      </View>
      {footnote ? (
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line, padding: Space.xl, marginTop: Space.lg }}>
          <T kind="small" muted>
            {FOOTNOTE}
          </T>
        </View>
      ) : null}
    </ScrollView>
  );
}

// The faint vertical lines the site draws over every navy area.
export function YardLines({ spacing = 80 }: { spacing?: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
      {Array.from({ length: 12 }, (_, i) => (
        <View key={i} style={{ width: spacing, borderRightWidth: 2, borderRightColor: 'rgba(255,255,255,0.06)' }} />
      ))}
    </View>
  );
}

export function Card({
  children,
  style,
  onPress,
  featured,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  // The site's highlighted card: turf gradient with yard lines.
  featured?: boolean;
}) {
  const c = useColors();
  const base: StyleProp<ViewStyle> = [
    {
      backgroundColor: featured ? c.turf : c.surface,
      borderRadius: Radius.lg,
      borderWidth: 1,
      borderColor: featured ? c.turf : c.line,
      padding: Space.lg,
      gap: Space.sm,
      overflow: 'hidden',
    },
    featured ? { backgroundImage: `linear-gradient(180deg, ${c.turf}, ${c.turfDeep})` } : null,
    style,
  ];
  const inner = (
    <>
      {featured ? <YardLines /> : null}
      {children}
    </>
  );
  if (!onPress) return <View style={base}>{inner}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.75 }]}>
      {inner}
    </Pressable>
  );
}

export function Note({ children, tone }: { children: ReactNode; tone?: 'warn' }) {
  const c = useColors();
  return (
    <View style={{ backgroundColor: tone === 'warn' ? c.accentSoft : c.row, borderRadius: Radius.md, padding: Space.md }}>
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

// The method behind a number, kept out of the way: a small link that opens the explanation.
export function HowItWorks({ children, label = 'How it’s calculated' }: { children: ReactNode; label?: string }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T kind="small" color={c.muted} onPress={() => setOpen(!open)} style={{ fontWeight: '600' }}>
        {label} {open ? '▾' : '›'}
      </T>
      {open ? (
        <T kind="small" muted>
          {children}
        </T>
      ) : null}
    </View>
  );
}

// A button that leaves the app for ESPN Fantasy, marked with an arrow so it's clear it goes elsewhere.
export function EspnButton({ label, url, kind = 'plain' }: { label: string; url: string; kind?: 'primary' | 'plain' }) {
  return <Button label={`${label} ↗`} kind={kind} onPress={() => openEspn(url)} />;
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
        borderWidth: primary ? 0 : 1,
        borderColor: c.line,
      })}>
      <T kind="h3" color={primary ? '#FFFFFF' : c.text}>
        {label}
      </T>
    </Pressable>
  );
}

// A row inside a card that opens something; the chevron says so.
export function LinkRow({ label, detail, sub, onPress }: { label: string; detail?: string; sub?: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: Space.md, gap: Space.sm, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ fontWeight: '600' }}>{label}</T>
        {sub ? (
          <T kind="small" muted>
            {sub}
          </T>
        ) : null}
      </View>
      {detail ? (
        <T kind="small" muted>
          {detail}
        </T>
      ) : null}
      <T muted>›</T>
    </Pressable>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }, style]} />;
}

// The site's avatar: a navy circle with a red ring and the manager's initials (or their photo).
export function Avatar({ id, size = 36 }: { id: string | null | undefined; size?: number }) {
  const { managers } = useLeague();
  const c = useColors();
  const m = id ? managers[id] : undefined;
  const ring = Math.max(2, Math.round(size / 22));
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: 'hidden',
        borderWidth: ring,
        borderColor: c.accent,
        backgroundColor: c.turf,
        backgroundImage: `linear-gradient(180deg, ${c.turf}, ${c.turfDeep})`,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text style={{ color: c.onTurf, fontFamily: fontFor('display', 900), fontSize: size * 0.42 }}>
        {m ? initials(m.full || m.name) : '?'}
      </Text>
      {m?.photo ? (
        <Image source={{ uri: `${SITE_URL}${m.photo}` }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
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
          fontFamily: fontFor('body', 700),
          color: '#fff',
          backgroundColor: color ?? c.turf,
          paddingHorizontal: 7,
          paddingVertical: 2,
          borderRadius: 6,
          overflow: 'hidden',
          letterSpacing: 0.6,
          alignSelf: 'flex-start',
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
            style={{ flex: 1, paddingVertical: 8, borderRadius: Radius.sm, alignItems: 'center', backgroundColor: on ? c.surface : 'transparent' }}>
            <T kind="small" style={{ fontWeight: on ? '700' : '500' }}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

// The site's round chip pickers (weeks, seasons).
export function Chips<K extends string | number>({
  options,
  value,
  onChange,
  round,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
  round?: boolean;
}) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={String(o.key)}
            onPress={() => onChange(o.key)}
            style={({ pressed }) => ({
              minWidth: round ? 40 : undefined,
              height: 40,
              paddingHorizontal: round ? 10 : 15,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: on ? c.turf : c.line,
              backgroundColor: on ? c.turf : c.surface,
              opacity: pressed ? 0.7 : 1,
            })}>
            <T style={{ fontWeight: '600' }} color={on ? c.onTurf : c.text}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

// A number with a small label under it ("9-4 / Record").
export function Stat({
  value,
  label,
  color,
  big,
  align = 'flex-start',
  onTurf,
}: {
  value: string;
  label: string;
  color?: string;
  big?: boolean;
  align?: 'flex-start' | 'center' | 'flex-end';
  onTurf?: boolean; // on a navy card: light text in both themes
}) {
  return (
    <View style={{ alignItems: align, gap: 1 }}>
      <T kind={big ? 'display' : 'num'} color={color ?? (onTurf ? '#fff' : undefined)} style={big ? { fontSize: 26, lineHeight: 28 } : { fontSize: 16 }}>
        {value}
      </T>
      <T muted={!onTurf} color={onTurf ? 'rgba(243,245,239,0.7)' : undefined} style={{ fontSize: 11.5, fontWeight: '600' }}>
        {label}
      </T>
    </View>
  );
}

// A titled block within a page: optional kicker, headline, a "more →" link under it.
export function Section({
  title,
  kicker,
  lede,
  action,
  children,
}: {
  title: string;
  kicker?: string;
  lede?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: Space.md }}>
      <Heading kicker={kicker} title={title} lede={lede} action={action} />
      {children}
    </View>
  );
}
