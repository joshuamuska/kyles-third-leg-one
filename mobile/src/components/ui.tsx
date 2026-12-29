import { Image } from 'expo-image';
import { useScrollToTop } from 'expo-router';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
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

import { Skeleton } from '@/components/skeleton';
import { initials, managerColor, managerPhoto, playerImage } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { openEspn } from '@/lib/espn';
import { fontFor, Radius, Space, textOn, useColors, useStripes } from '@/lib/theme';
import type { Player } from '@/lib/types';

// Building blocks shared by every screen.

// One job per kind, so every screen reads the same:
//  Bricolage Grotesque: title (the page's title), h2 (a section's heading, always in capitals), display (headlines,
//  and the big numbers on cards).
//  Inter: name (people and titles inside cards), h3, body, small, kicker (small capitals over something),
//  num (numbers in rows and tables).
type Kind = 'title' | 'display' | 'h2' | 'name' | 'h3' | 'body' | 'small' | 'kicker' | 'num';
const KINDS: Record<Kind, { family: 'display' | 'body'; style: TextStyle }> = {
  title: { family: 'display', style: { fontSize: 33, lineHeight: 41, fontWeight: '700' } },
  display: { family: 'display', style: { fontSize: 22, lineHeight: 28, fontWeight: '700' } },
  h2: { family: 'display', style: { fontSize: 20, lineHeight: 26, fontWeight: '700', textTransform: 'uppercase' } },
  name: { family: 'body', style: { fontSize: 20, lineHeight: 26, fontWeight: '700' } },
  h3: { family: 'body', style: { fontSize: 16, lineHeight: 22, fontWeight: '700' } },
  body: { family: 'body', style: { fontSize: 15, lineHeight: 22, fontWeight: '400' } },
  small: { family: 'body', style: { fontSize: 13, lineHeight: 18, fontWeight: '400' } },
  kicker: { family: 'body', style: { fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' } },
  num: { family: 'body', style: { fontSize: 16, lineHeight: 21, fontWeight: '700', fontVariant: ['tabular-nums'] } },
};

type TProps = TextProps & { kind?: Kind; muted?: boolean; color?: string };
// The app's only text sizes. Anything in between snaps to the nearest one.
const SIZES = [11, 13, 15, 17, 20, 24, 28, 33, 40];
const snap = (n: number) => SIZES.reduce((a, b) => (Math.abs(b - n) <= Math.abs(a - n) ? b : a));
export function T({ kind = 'body', muted, color, style, ...rest }: TProps) {
  const c = useColors();
  const k = KINDS[kind];
  const flat = StyleSheet.flatten([k.style, style]) as TextStyle;
  const { fontWeight, ...without } = flat;
  if (without.fontSize) without.fontSize = snap(without.fontSize);
  // iOS clips the tops of tall letters (B, numbers) when a line is shorter than the font, so every
  // size gets a minimum line height.
  // (A kind's line height is set for its usual size; a bigger fontSize override needs more.)
  const minRatio = k.family === 'display' ? 1.24 : 1.22;
  if (without.fontSize && (!without.lineHeight || without.lineHeight < without.fontSize * minRatio))
    without.lineHeight = Math.ceil(without.fontSize * minRatio);
  // The headline font is drawn a little loose, so it's pulled in at every size.
  if (k.family === 'display' && without.letterSpacing == null) without.letterSpacing = -(without.fontSize ?? 20) * 0.025;
  // The weight chooses the font file; passing fontWeight too would make iOS fake a bolder version.
  return (
    <Text
      {...rest}
      style={[without, { fontFamily: fontFor(k.family, fontWeight as string), color: color ?? (muted ? c.muted : c.text) }]}
    />
  );
}

export function Kicker({ label, color }: { label: string; color?: string }) {
  return (
    <T kind="kicker" muted color={color}>
      {label}
    </T>
  );
}

// The logo: three bars hanging from the same height, the longest in the middle.
export function Logo({ size = 28, color }: { size?: number; color?: string }) {
  const c = useColors();
  const u = size / 52;
  const bar = (h: number) => <View style={{ width: 12 * u, height: h * u, borderRadius: 6 * u, backgroundColor: color ?? c.text }} />;
  return (
    <View accessible={false} style={{ height: size, width: 50 * u, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      {bar(34)}
      {bar(52)}
      {bar(34)}
    </View>
  );
}

// Section heading: an optional small label, a headline, an optional line under it. A "more" link sits
// on the headline's line.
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
    <View style={{ gap: 4 }}>
      {kicker ? <Kicker label={kicker} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Space.md }}>
        <T kind={big ? 'title' : 'h2'} style={big ? { fontSize: 30, lineHeight: 38 } : undefined} accessibilityRole="header">
          {title}
        </T>
        {lede || title.length > 20 ? null : action}
      </View>
      {lede ? <T muted>{lede}</T> : null}
      {lede || title.length > 20 ? action : null}
    </View>
  );
}

// "Full power rankings ›" style link.
export function More({ label, onPress, color }: { label: string; onPress: () => void; color?: string }) {
  return (
    <T color={color} style={{ fontWeight: '700', fontSize: 14.5 }} onPress={onPress} suppressHighlighting accessibilityRole="link">
      {label} ›
    </T>
  );
}

export const FOOTNOTE =
  '2021–2025: final standings only. Points and matchups start in 2026.';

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
  // Tapping the tab you're already on goes back to the top, so a double tap on any tab does too.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(scroll);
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
      ref={scroll}
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ paddingBottom: Space.xxl }}
      contentInsetAdjustmentBehavior={header ? 'never' : 'automatic'}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      refreshControl={
        refresh ? <RefreshControl refreshing={pulling} onRefresh={pull} tintColor={c.muted} /> : undefined
      }>
      {header}
      <View style={[{ paddingHorizontal: Space.lg, paddingTop: header ? Space.xs : Space.lg, paddingBottom: Space.lg, gap: 26 }, contentStyle]}>
        {kicker || title ? <Heading kicker={kicker} title={title ?? ''} lede={lede} big /> : null}
        {error ? <Note tone="warn">{error}</Note> : null}
        {league.pastYear ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.row, borderRadius: Radius.md, paddingHorizontal: Space.lg, minHeight: 44 }}>
            <T style={{ fontWeight: '700' }}>{league.pastYear} season</T>
            <More label="Current season" color={c.muted} onPress={() => league.setViewYear(null)} />
          </View>
        ) : null}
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

export function Card({
  children,
  style,
  onPress,
  featured,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  // The black card, dark in both themes. Text on it uses onTurf.
  featured?: boolean;
}) {
  const c = useColors();
  const base: StyleProp<ViewStyle> = [
    {
      backgroundColor: featured ? c.turf : c.surface,
      borderRadius: Radius.lg,
      borderWidth: 1,
      borderColor: featured ? c.turfEdge : c.edge,
      padding: Space.lg,
      gap: Space.sm,
      overflow: 'hidden',
    },
    style,
  ];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.75 }]}>
      {children}
    </Pressable>
  );
}

export function Note({ children, tone }: { children: ReactNode; tone?: 'warn' }) {
  const c = useColors();
  return (
    <View style={{ backgroundColor: tone === 'warn' ? c.liveSoft : c.row, borderRadius: Radius.md, padding: Space.md }}>
      <T kind="small" color={tone === 'warn' ? c.live : c.muted}>
        {children}
      </T>
    </View>
  );
}

export function Loading() {
  return <Skeleton />;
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
        backgroundColor: primary ? c.ink : 'transparent',
        minHeight: 46,
        justifyContent: 'center',
        borderRadius: Radius.md,
        paddingVertical: Space.md,
        paddingHorizontal: Space.lg,
        alignItems: 'center',
        opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
        borderWidth: primary ? 0 : 1,
        borderColor: c.line,
      })}>
      <T kind="h3" color={primary ? c.onInk : c.text}>
        {label}
      </T>
    </Pressable>
  );
}

// A row inside a card that opens something; the chevron says so.
export function LinkRow({ i = 0, label, detail, sub, onPress }: { i?: number; label: string; detail?: string; sub?: string; onPress: () => void }) {
  const stripe = useStripes();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: Space.sm, ...stripe(i), opacity: pressed ? 0.6 : 1 })}>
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

// A circle in the manager's own color with their initials (or their photo).
export function Avatar({ id, size = 36, ring }: { id: string | null | undefined; size?: number; ring?: string }) {
  const { managers } = useLeague();
  const c = useColors();
  const m = id ? managers[id] : undefined;
  const bg = managerColor(managers, id, c);
  const rim = Math.max(1.5, size * 0.05);
  const photo = managerPhoto(m);
  // Initials show until the picture is in, and stay if it can't load. Logos can be see-through, so
  // they hide once it has.
  const [shown, setShown] = useState<string | null>(null);
  const dot = (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      {photo && shown === photo ? null : (
        <Text allowFontScaling={false} style={{ color: textOn(bg), fontFamily: fontFor('display', 700), fontSize: size * 0.38 }}>
          {m ? initials(m.full || m.name) : '?'}
        </Text>
      )}
      {photo ? (
        // The rim keeps his color showing around the picture.
        <Image
          source={{ uri: photo }}
          onLoad={() => setShown(photo)}
          style={{ position: 'absolute', top: rim, left: rim, right: rim, bottom: rim, borderRadius: size / 2 }}
          contentFit="cover"
          transition={150}
        />
      ) : null}
    </View>
  );
  if (!ring) return dot;
  return <View style={{ padding: 2, borderWidth: 2, borderColor: ring, borderRadius: size, backgroundColor: c.bg }}>{dot}</View>;
}

export function PlayerImage({ p, size = 32 }: { p: Pick<Player, 'id' | 'pos' | 'nfl'>; size?: number }) {
  const c = useColors();
  const uri = playerImage(p, size > 40);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.row, overflow: 'hidden' }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" /> : null}
    </View>
  );
}

export function Pill({ label, color, style }: { label: string; color?: string; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  const bg = color ?? c.muted;
  return (
    <Text
      style={[
        {
          fontSize: 11,
          fontFamily: fontFor('body', 700),
          color: textOn(bg),
          backgroundColor: bg,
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
    <View style={{ flexDirection: 'row', backgroundColor: c.row, borderRadius: Radius.md, padding: 4 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 40, justifyContent: 'center', borderRadius: Radius.sm, alignItems: 'center', backgroundColor: on ? c.ink : 'transparent' }}>
            <T color={on ? c.onInk : c.muted} style={{ fontWeight: '600', fontSize: 14 }} numberOfLines={1}>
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
  scroll,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
  round?: boolean;
  scroll?: boolean; // one row that swipes sideways, starting at the newest
}) {
  const c = useColors();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const row = (
    <View style={{ flexDirection: 'row', flexWrap: scroll ? 'nowrap' : 'wrap', gap: 8 }}>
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
              borderColor: on ? c.ink : c.line,
              backgroundColor: on ? c.ink : c.surface,
              opacity: pressed ? 0.7 : 1,
            })}>
            <T style={{ fontWeight: '600' }} color={on ? c.onInk : c.text}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
  if (!scroll) return row;
  return (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })} style={{ marginHorizontal: -Space.lg }} contentContainerStyle={{ paddingHorizontal: Space.lg }}>
      {row}
    </ScrollView>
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
  onTurf?: boolean; // on a black card: light text in both themes
}) {
  return (
    <View style={{ alignItems: align, gap: 1 }}>
      <T kind={big ? 'display' : 'num'} color={color ?? (onTurf ? '#fff' : undefined)} style={big ? { fontSize: 24, lineHeight: 30 } : { fontSize: 16 }}>
        {value}
      </T>
      <T muted={!onTurf} color={onTurf ? 'rgba(255,255,255,0.72)' : undefined} style={{ fontSize: 11.5, fontWeight: '600' }}>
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
