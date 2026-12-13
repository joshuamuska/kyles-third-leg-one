import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Lineups } from '@/components/lineups';
import { Avatar, Card, Divider, Stat, T, YardLines } from '@/components/ui';
import { f1, f2, managerName, rec } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Palette, Radius, Space, useColors } from '@/lib/theme';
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

// Home page's top-five card: big rank number, ring avatar, name, team, record, blurb.
export function RankTopCard({ r, blurb }: { r: Ranking; blurb?: string }) {
  const { managers } = useLeague();
  const c = useColors();
  const first = r.rank === 1;
  const on = first ? Palette.dark : c;
  return (
    <Card featured={first} onPress={() => openManager(r.manager)} style={{ gap: 6, borderTopWidth: 3, borderTopColor: c.accent }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <T kind="display" color={on.text} style={{ fontSize: 56, lineHeight: 56, fontWeight: '900' }}>
          {r.rank}
        </T>
        <Avatar id={r.manager} size={52} />
      </View>
      <View>
        <T kind="display" color={on.text} style={{ fontSize: 26, lineHeight: 28 }}>
          {managerName(managers, r.manager, r.name)}
        </T>
        <T kind="small" color={on.muted}>
          {r.name.trim()}
        </T>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <T kind="num" color={on.text} style={{ fontSize: 15 }}>
          {rec(r)}
        </T>
        <Move r={r} />
      </View>
      {blurb ? (
        <>
          <Divider style={{ marginVertical: 6, backgroundColor: first ? 'rgba(255,255,255,0.18)' : c.line }} />
          <T kind="small" color={on.text} style={{ lineHeight: 20 }}>
            {blurb}
          </T>
        </>
      ) : null}
    </Card>
  );
}

// Power rankings page row: rank and movement, avatar, name, blurb, then the numbers behind it.
export function RankRow({ r, blurb }: { r: Ranking; blurb?: string }) {
  const { managers } = useLeague();
  const c = useColors();
  return (
    <Card
      onPress={() => openManager(r.manager)}
      style={[{ gap: Space.md }, r.rank === 1 && { borderLeftWidth: 4, borderLeftColor: c.accent }]}>
      <View style={{ flexDirection: 'row', gap: Space.md, alignItems: 'center' }}>
        <View style={{ width: 36, alignItems: 'center' }}>
          <T kind="display" style={{ fontSize: 40, lineHeight: 40, fontWeight: '900' }}>
            {r.rank}
          </T>
          <Move r={r} />
        </View>
        <Avatar id={r.manager} size={46} />
        <View style={{ flex: 1 }}>
          <T kind="display" style={{ fontSize: 26, lineHeight: 28 }}>
            {managerName(managers, r.manager, r.name)}
          </T>
          <T kind="small" muted>
            {r.name.trim()}
          </T>
        </View>
      </View>
      {blurb ? <T style={{ fontSize: 15, lineHeight: 22 }}>{blurb}</T> : null}
      <Divider />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Stat value={rec(r)} label="Record" />
        <Stat value={`${r.allPlay[0]}-${r.allPlay[1]}${r.allPlay[2] ? `-${r.allPlay[2]}` : ''}`} label="All-play" />
        <Stat value={f1(r.ppg)} label="Per week" />
        <Stat value={f1(r.last3)} label="Last 3" />
        {r.score != null ? <Stat value={f1(r.score)} label="Score" color={c.accentText} big /> : null}
      </View>
    </Card>
  );
}

// This season's game card: both teams with scores, the recap, and lineups you can open in place.
export function GameCard({ m }: { m: Matchup }) {
  const { managers } = useLeague();
  const c = useColors();
  const [open, setOpen] = useState(false);
  const sides = [m.home, m.away].filter(Boolean) as Side[];
  const top = Math.max(...sides.map((s) => s.score));
  return (
    <Card style={{ gap: Space.md }}>
      {sides.map((s) => {
        const win = m.final && sides.length > 1 && s.score === top;
        return (
          <View key={s.espnId} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <Pressable style={{ flex: 1 }} onPress={() => openManager(s.manager)}>
              <T style={{ fontWeight: '600', textDecorationLine: 'underline', fontSize: 17 }}>
                {managerName(managers, s.manager, s.name)}
              </T>
              <T kind="small" muted>
                {s.name.trim()}
              </T>
            </Pressable>
            <T kind="num" style={{ fontSize: 26, lineHeight: 30, fontWeight: win ? '800' : '600' }} color={win ? c.text : c.muted}>
              {f2(s.score)}
            </T>
          </View>
        );
      })}
      {m.recap ? (
        <T style={{ fontSize: 15.5, lineHeight: 23 }}>{m.recap}</T>
      ) : !m.final ? (
        <T kind="small" muted>
          In progress. The recap is written once the week is final.
        </T>
      ) : null}
      {m.away ? (
        <Pressable onPress={() => setOpen((v) => !v)} hitSlop={8}>
          <T kind="small" muted style={{ fontWeight: '700' }}>
            {open ? '▾' : '▸'} Lineups
          </T>
        </Pressable>
      ) : null}
      {open ? (
        <View style={{ gap: Space.sm }}>
          <Lineups m={m} bare />
          <T
            kind="small"
            color={c.accentText}
            style={{ fontWeight: '700' }}
            onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: m.key } })}>
            Benches and full matchup →
          </T>
        </View>
      ) : null}
    </Card>
  );
}

// A championship banner for the Hall of Champions: navy pennant, red top, notch at the bottom.
export function Banner({ row, onPress }: { row: HistoryRow; onPress?: () => void }) {
  const { managers } = useLeague();
  const c = useColors();
  const P = Palette.dark;
  const W = 150;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ width: W, opacity: pressed ? 0.8 : 1 })}>
      <View
        style={{
          backgroundColor: P.turf,
          backgroundImage: `linear-gradient(180deg, ${P.turf}, ${P.turfDeep})`,
          borderTopWidth: 4,
          borderTopColor: P.accent,
          paddingTop: 18,
          paddingBottom: 24,
          alignItems: 'center',
          overflow: 'hidden',
        }}>
        <YardLines spacing={50} />
        <T kind="display" color={P.onTurf} style={{ fontSize: 46, lineHeight: 46, fontWeight: '900' }}>
          {row.year}
        </T>
        <T kind="display" color={P.onTurf} style={{ fontSize: 26, lineHeight: 28, marginTop: 10 }}>
          {managerName(managers, row.id, row.id)}
        </T>
        <T kind="small" color="#C9D4E5" numberOfLines={1} style={{ paddingHorizontal: 8 }}>
          {row.team}
        </T>
        <T kind="small" color="#C9D4E5" style={{ marginTop: 16, fontWeight: '600' }}>
          {row.w}-{row.l}
        </T>
      </View>
      {/* The swallowtail: two triangles in the page color cut a V into the bottom. */}
      <View style={{ flexDirection: 'row', height: 22, backgroundColor: P.turfDeep }}>
        <View
          style={{
            width: 0,
            height: 0,
            borderLeftWidth: W / 2,
            borderTopWidth: 22,
            borderLeftColor: 'transparent',
            borderTopColor: P.turfDeep,
            backgroundColor: c.bg,
          }}
        />
        <View
          style={{
            width: 0,
            height: 0,
            borderRightWidth: W / 2,
            borderTopWidth: 22,
            borderRightColor: 'transparent',
            borderTopColor: P.turfDeep,
            backgroundColor: c.bg,
          }}
        />
      </View>
    </Pressable>
  );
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
}: {
  head: string[];
  rows: (string | number)[][];
  widths: (number | 'flex')[];
  align?: ('left' | 'right')[];
  onPressRow?: (i: number) => void;
  onPressHead?: (i: number) => void;
  highlight?: (i: number) => boolean;
}) {
  const c = useColors();
  const cell = (j: number) => ({
    width: widths[j] === 'flex' ? undefined : (widths[j] as number),
    flex: widths[j] === 'flex' ? 1 : undefined,
    textAlign: align?.[j] ?? (j === 0 ? 'left' : 'right'),
  });
  return (
    <View style={{ borderRadius: Radius.lg, borderWidth: 1, borderColor: c.line, overflow: 'hidden', backgroundColor: c.surface }}>
      <View style={{ flexDirection: 'row', paddingHorizontal: Space.md, paddingVertical: 10, gap: 8, backgroundColor: c.row }}>
        {head.map((h, j) => (
          <T
            key={j}
            kind="small"
            muted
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
            backgroundColor: highlight?.(i) ? c.row : c.surface,
          }}>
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

// First paragraph with a big red first letter, like the site's articles.
export function DropCap({ text }: { text: string }) {
  const c = useColors();
  return (
    <T style={{ fontSize: 16.5, lineHeight: 25 }}>
      <T kind="display" color={c.accent} style={{ fontSize: 46, lineHeight: 46, fontWeight: '900' }}>
        {text.charAt(0)}
      </T>
      {text.slice(1)}
    </T>
  );
}
