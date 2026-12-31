import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Card, Logo, Stat, T } from '@/components/ui';
import { f1, f2, managerName, rec } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useGameTime } from '@/lib/preview';
import { Radius, Space, useColors, useScheme } from '@/lib/theme';
import type { HistoryRow, Matchup, Ranking, Side } from '@/lib/types';

const openManager = (id: string | null | undefined) => id && router.push({ pathname: '/manager/[id]', params: { id } });

// ▲2 / ▼1 / – next to a power ranking.
export function Move({ r }: { r: Ranking }) {
  const c = useColors();
  const move = r.prev ? r.prev - r.rank : 0;
  return (
    <T style={{ fontSize: 13, fontWeight: '700' }} color={move > 0 ? c.up : move < 0 ? c.down : c.muted}>
      {move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : '–'}
    </T>
  );
}

// Home's power rankings: one line each.
export function RankLine({ r }: { r: Ranking }) {
  const { managers } = useLeague();
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" onPress={() => openManager(r.manager)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line, opacity: pressed ? 0.6 : 1 })}>
      <T kind="display" style={{ fontSize: 24, width: 22 }}>
        {r.rank}
      </T>
      <Avatar id={r.manager} size={36} />
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: '700' }}>{managerName(managers, r.manager, r.name)}</T>
        <T kind="small" muted numberOfLines={1}>
          {r.name.trim()}
        </T>
      </View>
      <T style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }} color={c.text}>
        {rec(r)}
      </T>
      <View style={{ width: 28, alignItems: 'flex-end' }}>
        <Move r={r} />
      </View>
    </Pressable>
  );
}

// Both teams of a game on two lines with their pictures, winner or leader first.
export function ScoreLines({ m }: { m: Matchup }) {
  const { managers } = useLeague();
  const [a, b] = !m.away || m.home.score >= m.away.score ? [m.home, m.away] : [m.away, m.home];
  const started = a.score > 0;
  return (
    <View style={{ gap: 6 }}>
      {[a, b].map((s, j) =>
        s ? (
          <View key={s.espnId} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm }}>
            <Avatar id={s.manager} size={26} />
            <T numberOfLines={1} style={{ flex: 1, fontWeight: j && started ? '500' : '700' }} muted={!!j && started}>
              {managerName(managers, s.manager, s.name)}
            </T>
            <T style={{ fontWeight: j && started ? '500' : '700', fontVariant: ['tabular-nums'] }} muted={!!j || !started}>
              {started ? f2(s.score) : '–'}
            </T>
          </View>
        ) : null,
      )}
    </View>
  );
}

// Power rankings page row: rank and movement, avatar, name, blurb, then the numbers behind it.
export function RankRow({ r, blurb }: { r: Ranking; blurb?: string }) {
  const { managers } = useLeague();
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openManager(r.manager)}
      style={({ pressed }) => ({ gap: Space.md, paddingVertical: 18, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flexDirection: 'row', gap: Space.md, alignItems: 'center' }}>
        <View style={{ width: 36, alignItems: 'center' }}>
          <T kind="display" style={{ fontSize: 29 }}>
            {r.rank}
          </T>
          <Move r={r} />
        </View>
        <Avatar id={r.manager} size={46} />
        <View style={{ flex: 1 }}>
          <T kind="name">
            {managerName(managers, r.manager, r.name)}
          </T>
          <T kind="small" muted>
            {r.name.trim()}
          </T>
        </View>
      </View>
      {blurb ? <T style={{ fontSize: 15, lineHeight: 22 }}>{blurb}</T> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Stat value={rec(r)} label="Record" />
        <Stat value={`${r.allPlay[0]}-${r.allPlay[1]}${r.allPlay[2] ? `-${r.allPlay[2]}` : ''}`} label="All-play" />
        <Stat value={f1(r.ppg)} label="Per week" />
        <Stat value={f1(r.last3)} label="Last 3" />
        {r.score != null ? <Stat value={f1(r.score)} label="Score" big /> : null}
      </View>
    </Pressable>
  );
}

// The Season tab's game card: both teams with scores and the first lines of the recap (or the preview
// until it's final). Tapping it opens the matchup, with all of the writing and the lineups.
export function GameCard({ m, round }: { m: Matchup; round?: string }) {
  const { managers } = useLeague();
  const c = useColors();
  const playing = useGameTime();
  const sides = ([m.home, m.away].filter(Boolean) as Side[]).sort((a, b) => b.score - a.score);
  const started = sides[0].score > 0;
  const text = m.recap || (m.final ? '' : m.preview);
  const state = m.final ? 'Final' : !started ? '' : playing ? 'LIVE' : 'In progress';
  return (
    <Card onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: m.key } })} style={{ gap: 10 }}>
      {round || state ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T kind="small" style={{ fontWeight: '700' }} color={round && round !== 'Consolation' ? c.champ : c.muted}>
            {round ?? ''}
          </T>
          <T kind="small" style={{ fontWeight: '700' }} color={state === 'LIVE' ? c.live : c.muted}>
            {state}
          </T>
        </View>
      ) : null}
      {sides.map((s, j) => {
        const dim = started && j > 0;
        return (
          <View key={s.espnId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar id={s.manager} size={32} />
            <T style={{ flex: 1, fontWeight: dim ? '500' : '700', fontSize: 17 }} muted={dim} numberOfLines={1}>
              {managerName(managers, s.manager, s.name)}
            </T>
            <T kind="display" style={{ fontSize: 20, fontVariant: ['tabular-nums'] }} muted={dim}>
              {m.away ? f2(s.score) : 'Bye'}
            </T>
          </View>
        );
      })}
      {text ? (
        <T kind="small" muted numberOfLines={2} style={{ lineHeight: 20 }}>
          {text.split('\n')[0]}
        </T>
      ) : null}
    </Card>
  );
}

// A championship banner for the Hall of Champions: gold cloth hanging from a rod, with the league's logo
// at the top and a notch at the bottom. `big` is the champion screen's, which hangs its own rod.
export function Banner({ row, big, onPress }: { row: HistoryRow; big?: boolean; onPress?: () => void }) {
  const { managers } = useLeague();
  const dark = useScheme() === 'dark';
  const k = big ? 1.55 : 1;
  const W = 126 * k;
  const [top, cloth] = dark ? ['#F2C84B', '#DFA526'] : ['#F9D65C', '#EDB521'];
  const cap = { maxFontSizeMultiplier: 1.2, numberOfLines: 1 } as const;
  const cut = (left: boolean) => (
    <View
      style={{
        width: 0,
        height: 0,
        borderTopWidth: 20 * k,
        borderTopColor: cloth,
        ...(left ? { borderRightWidth: W / 2, borderRightColor: 'transparent' } : { borderLeftWidth: W / 2, borderLeftColor: 'transparent' }),
      }}
    />
  );
  return (
    <Pressable accessibilityRole="button" disabled={!onPress} onPress={onPress} style={({ pressed }) => ({ alignItems: 'center', opacity: pressed ? 0.8 : 1 })}>
      {big ? null : <BannerRod />}
      <View style={{ width: W, backgroundColor: cloth, backgroundImage: `linear-gradient(180deg, ${top}, ${cloth})`, paddingTop: 12 * k, paddingBottom: 8 * k, paddingHorizontal: 5, alignItems: 'center' }}>
        <Logo size={26 * k} color="#1A1300" />
        <T kind="display" color="#1A1300" {...cap} style={{ fontSize: 28 * k, lineHeight: 34 * k, marginTop: 5 * k }}>
          {row.year}
        </T>
        <T kind="name" color="#1A1300" {...cap} style={{ fontSize: 17 * k, lineHeight: 22 * k, marginTop: 2 * k }}>
          {managerName(managers, row.id, row.id)}
        </T>
        <T kind="small" color="#4A3500" {...cap} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 11 * k, lineHeight: 15 * k }}>
          {row.team}
        </T>
        <T kind="small" color="#4A3500" {...cap} style={{ marginTop: 5 * k, fontWeight: '600', fontSize: 12 * k, lineHeight: 16 * k }}>
          {row.w}-{row.l}
        </T>
      </View>
      {/* The swallowtail: a triangle in the banner's color on each side leaves a V cut out of the middle. */}
      <View style={{ flexDirection: 'row', height: 20 * k }}>
        {cut(true)}
        {cut(false)}
      </View>
    </Pressable>
  );
}

// The rod a banner hangs from. It's separate so the champion screen can unroll the cloth from behind it.
export function BannerRod({ big }: { big?: boolean }) {
  const dark = useScheme() === 'dark';
  const k = big ? 1.55 : 1;
  return <View style={{ width: 138 * k, height: 7 * k, borderRadius: 4 * k, backgroundColor: dark ? '#8A5F12' : '#111111' }} />;
}

// A plain table: a header row and rows of cells, sized by `widths` (a number is a fixed width).
export function Table({
  head,
  rows,
  widths,
  align,
  onPressRow,
  onPressHead,
  highlight,
  lead,
}: {
  head: string[];
  rows: (string | number)[][];
  widths: (number | 'flex')[];
  align?: ('left' | 'right')[];
  onPressRow?: (i: number) => void;
  onPressHead?: (i: number) => void;
  highlight?: (i: number) => boolean;
  lead?: (i: number) => ReactNode; // something small before the first cell, like a manager's picture
}) {
  const c = useColors();
  const cell = (j: number) => ({
    width: widths[j] === 'flex' ? undefined : (widths[j] as number),
    flex: widths[j] === 'flex' ? 1 : undefined,
    textAlign: align?.[j] ?? (j === 0 ? 'left' : 'right'),
  });
  return (
    <View style={{ borderRadius: Radius.lg, borderWidth: 1, borderColor: c.edge, overflow: 'hidden', backgroundColor: c.surface }}>
      <View style={{ flexDirection: 'row', paddingHorizontal: Space.md, paddingVertical: 10, gap: 8, backgroundColor: c.head }}>
        {lead ? <View style={{ width: 24 }} /> : null}
        {head.map((h, j) => (
          <T
            key={j}
            kind="small"
            color={c.onHead}
            onPress={onPressHead ? () => onPressHead(j) : undefined}
            style={[{ fontWeight: '600' }, cell(j)]}>
            {h}
          </T>
        ))}
      </View>
      {rows.map((r, i) => (
        <Pressable
          key={i}
          disabled={!onPressRow}
          onPress={() => onPressRow?.(i)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: Space.md,
            paddingVertical: 11,
            gap: 8,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: c.line,
            backgroundColor: highlight?.(i) ? c.row : i % 2 ? c.alt : c.surface,
          }}>
          {lead?.(i)}
          {r.map((v, j) => (
            <T
              key={j}
              numberOfLines={1}
              style={[
                { fontWeight: j === 0 ? '700' : '500', fontVariant: ['tabular-nums'], fontSize: 15 },
                cell(j),
              ]}
              muted={j > 0 && typeof v === 'string' && !/\d/.test(v)}>
              {v}
            </T>
          ))}
        </Pressable>
      ))}
    </View>
  );
}

// The opening paragraph of a roundup, set a touch larger like the site's lead paragraph.
// (The site's big red drop cap isn't used: on iOS one oversized letter stretches the spacing of
// every line in the paragraph.)
export function DropCap({ text }: { text: string }) {
  return <T style={{ fontSize: 17.5, lineHeight: 26 }}>{text}</T>;
}
