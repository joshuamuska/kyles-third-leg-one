import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Card, Empty, Page, Pill, PlayerImage, Section, T } from '@/components/ui';
import { f2, managerName, slotName, slotRank, statusLabel } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Space, useColors } from '@/lib/theme';
import type { Matchup, Player, Side } from '@/lib/types';

function findMatchup(seasons: ReturnType<typeof useLeague>['seasons'], key: string) {
  for (const s of seasons) for (const w of s.weeks) for (const m of w.matchups) if (m.key === key) return { s, w, m };
  return null;
}

// "Christian McCaffrey" -> "C. McCaffrey" so two lineups fit side by side. D/STs use the team code.
const short = (p: Player) => {
  if (p.pos === 'D/ST') return p.nfl && p.nfl !== 'FA' ? `${p.nfl} D/ST` : p.name;
  const parts = p.name.split(' ');
  return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : p.name;
};

const byslot = (ps: Player[]) => [...ps].sort((a, b) => slotRank(a.slot) - slotRank(b.slot));

function PlayerCell({ p, align, best }: { p?: Player; align: 'left' | 'right'; best: boolean }) {
  if (!p) return <View style={{ flex: 1 }} />;
  const right = align === 'right';
  const tag = statusLabel(p.status);
  return (
    <View style={{ flex: 1, flexDirection: right ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
      <PlayerImage p={p} size={24} />
      <View style={{ flex: 1, alignItems: right ? 'flex-end' : 'flex-start' }}>
        <T kind="small" numberOfLines={1} style={{ fontWeight: '600', fontSize: 12 }}>
          {short(p)}
        </T>
        <T kind="small" muted numberOfLines={1} style={{ fontSize: 11 }}>
          {p.pos} · {p.nfl}
          {tag ? ` · ${tag}` : ''}
        </T>
      </View>
      <View style={{ alignItems: right ? 'flex-start' : 'flex-end', minWidth: 38 }}>
        <T kind="num" style={{ fontSize: 14, fontWeight: best ? '800' : '500' }}>
          {f2(p.pts)}
        </T>
        <T muted style={{ fontSize: 10 }}>
          {f2(p.proj)}
        </T>
      </View>
    </View>
  );
}

function Lineups({ m }: { m: Matchup }) {
  const c = useColors();
  const home = byslot(m.home.starters);
  const away = byslot(m.away?.starters ?? []);
  const n = Math.max(home.length, away.length);
  const rows = Array.from({ length: n }, (_, i) => [home[i], away[i]] as const);
  return (
    <Card style={{ paddingHorizontal: Space.sm, gap: 0 }}>
      {rows.map(([h, a], i) => (
        <View
          key={i}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingVertical: Space.sm,
            borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
            borderTopColor: c.line,
          }}>
          <PlayerCell p={h} align="left" best={!!h && !!a && h.pts > a.pts} />
          <T kind="small" muted style={{ width: 30, textAlign: 'center', fontSize: 9, fontWeight: '700' }}>
            {slotName((h ?? a)!.slot)}
          </T>
          <PlayerCell p={a} align="right" best={!!h && !!a && a.pts > h.pts} />
        </View>
      ))}
    </Card>
  );
}

function Bench({ side }: { side: Side }) {
  const { managers } = useLeague();
  const c = useColors();
  if (!side.bench?.length) return null;
  return (
    <View style={{ gap: Space.xs }}>
      <T kind="kicker" muted>
        {managerName(managers, side.manager, side.name)}’s bench
      </T>
      <Card style={{ gap: 0, paddingVertical: Space.xs }}>
        {side.bench.map((p, i) => (
          <View
            key={`${p.id}-${i}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: Space.sm,
              paddingVertical: Space.sm,
              borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
              borderTopColor: c.line,
            }}>
            <PlayerImage p={p} size={26} />
            <T kind="small" style={{ flex: 1 }} numberOfLines={1}>
              {p.name}{' '}
              <T kind="small" muted>
                {p.pos} · {p.nfl}
                {p.slot === 'IR' ? ' · IR' : ''}
                {p.status ? ` · ${statusLabel(p.status)}` : ''}
              </T>
            </T>
            <T kind="num" style={{ fontSize: 15 }}>
              {f2(p.pts)}
            </T>
          </View>
        ))}
      </Card>
    </View>
  );
}

function Head({ side, win }: { side: Side; win: boolean }) {
  const { managers } = useLeague();
  const c = useColors();
  return (
    <Pressable
      style={{ flex: 1, alignItems: 'center', gap: 4 }}
      onPress={() => side.manager && router.push({ pathname: '/manager/[id]', params: { id: side.manager } })}>
      <Avatar id={side.manager} size={56} />
      <T kind="h3" numberOfLines={1}>
        {managerName(managers, side.manager, side.name)}
      </T>
      <T kind="small" muted numberOfLines={1}>
        {side.name.trim()}
      </T>
      <T kind="num" style={{ fontSize: 30, fontWeight: win ? '800' : '500' }} color={win ? c.text : c.muted}>
        {f2(side.score)}
      </T>
    </Pressable>
  );
}

export default function MatchupScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const { seasons } = useLeague();
  const c = useColors();
  const found = findMatchup(seasons, key);

  if (!found) {
    return (
      <Page>
        <Empty title="Couldn't find this game" body="Pull down to refresh." />
      </Page>
    );
  }
  const { s, w, m } = found;
  const away = m.away;

  return (
    <Page>
      <Stack.Screen options={{ title: `Week ${w.week}` }} />
      <View style={{ flexDirection: 'row', gap: Space.sm, justifyContent: 'center' }}>
        <Pill label={m.final ? 'FINAL' : 'IN PROGRESS'} color={m.final ? c.turf : c.accent} />
        {m.playoff ? <Pill label="PLAYOFFS" color={c.champ} /> : null}
        <Pill label={`${s.season} · WEEK ${w.week}`} color={c.muted} />
      </View>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <Head side={m.home} win={!!away && m.final && m.home.score > away.score} />
          <T kind="kicker" muted style={{ marginTop: 22 }}>
            vs
          </T>
          {away ? <Head side={away} win={m.final && away.score > m.home.score} /> : <View style={{ flex: 1 }} />}
        </View>
      </Card>

      {m.recap ? (
        <Section title="Recap">
          <T style={{ fontSize: 17, lineHeight: 26 }}>{m.recap}</T>
        </Section>
      ) : !m.final ? (
        <T kind="small" muted>
          The recap is written once the week’s games are final.
        </T>
      ) : null}

      {away ? (
        <Section title="Lineups">
          <T kind="small" muted>
            Points, with ESPN’s projection underneath.
          </T>
          <Lineups m={m} />
        </Section>
      ) : null}

      <Bench side={m.home} />
      {away ? <Bench side={away} /> : null}
    </Page>
  );
}
