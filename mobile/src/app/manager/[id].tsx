import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Card, Empty, Page, Pill, Section, T } from '@/components/ui';
import { f2, managerName, ord, rec } from '@/lib/format';
import { useAllHistory } from '@/lib/history';
import { useLeague } from '@/lib/league';
import { Space, useColors } from '@/lib/theme';

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <T kind="h2">{value}</T>
      <T kind="small" muted>
        {label}
      </T>
    </View>
  );
}

export default function ManagerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { managers, season } = useLeague();
  const c = useColors();
  const all = useAllHistory();
  const m = managers[id];

  if (!m) {
    return (
      <Page>
        <Empty title="Manager not found" />
      </Page>
    );
  }

  const rows = all.filter((r) => r.id === id).sort((a, b) => b.year - a.year);
  const titles = rows.filter((r) => r.place === 1).length;
  const playoffs = rows.filter((r) => r.po).length;
  const live = season && !season.seasonOver ? season.teams.find((t) => t.manager === id) : undefined;
  const w = rows.reduce((s, r) => s + r.w, 0) + (live?.w ?? 0);
  const l = rows.reduce((s, r) => s + r.l, 0) + (live?.l ?? 0);

  // This season's games, newest first.
  const games =
    season?.weeks
      .flatMap((wk) =>
        wk.matchups
          .filter((x) => x.home.manager === id || x.away?.manager === id)
          .map((x) => {
            const mine = x.home.manager === id ? x.home : x.away!;
            const opp = x.home.manager === id ? x.away : x.home;
            return { wk, x, mine, opp };
          }),
      )
      .reverse() ?? [];

  return (
    <Page>
      <Stack.Screen options={{ title: m.name }} />
      <View style={{ alignItems: 'center', gap: Space.xs }}>
        <Avatar id={id} size={96} />
        <T kind="title">{m.full || m.name}</T>
        <View style={{ flexDirection: 'row', gap: Space.sm }}>
          {m.role ? <Pill label={m.role.toUpperCase()} color={c.accent} /> : null}
          {m.status === 'former' ? <Pill label={(m.left || 'FORMER MANAGER').toUpperCase()} color={c.muted} /> : null}
        </View>
        {live ? (
          <T muted>
            {live.name.trim()} · {rec(live)}
            {live.seed ? ` · ${ord(live.seed)} seed` : ''}
          </T>
        ) : null}
      </View>

      <Card style={{ flexDirection: 'row' }}>
        <Stat label={titles === 1 ? 'Title' : 'Titles'} value={String(titles)} />
        <Stat label="Playoff trips" value={String(playoffs)} />
        <Stat label="Career W-L" value={`${w}-${l}`} />
      </Card>

      {m.bio ? <T style={{ fontSize: 16, lineHeight: 24 }}>{m.bio}</T> : null}

      {live && games.length ? (
        <Section title={`${season!.season} games`}>
          <Card style={{ gap: 0, paddingVertical: Space.xs }}>
            {games.map(({ wk, x, mine, opp }, i) => {
              const result = !x.final ? '…' : !opp ? 'BYE' : mine.score > opp.score ? 'W' : mine.score < opp.score ? 'L' : 'T';
              return (
                <Pressable
                  key={x.key}
                  onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: x.key } })}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Space.md,
                    paddingVertical: Space.sm,
                    borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
                    borderTopColor: c.line,
                  }}>
                  <T kind="small" muted style={{ width: 30 }}>
                    W{wk.week}
                  </T>
                  <T kind="h3" style={{ width: 20 }} color={result === 'W' ? c.up : result === 'L' ? c.down : c.muted}>
                    {result}
                  </T>
                  <T style={{ flex: 1 }} numberOfLines={1}>
                    {opp ? `vs ${managerName(managers, opp.manager, opp.name)}` : 'Bye'}
                  </T>
                  <T kind="num" style={{ fontSize: 15 }}>
                    {f2(mine.score)}
                    {opp ? `–${f2(opp.score)}` : ''}
                  </T>
                </Pressable>
              );
            })}
          </Card>
        </Section>
      ) : null}

      {rows.length ? (
        <Section title="Season by season">
          <Card style={{ gap: 0, paddingVertical: Space.xs }}>
            {rows.map((r, i) => (
              <View
                key={r.year}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: Space.md,
                  paddingVertical: Space.sm,
                  borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
                  borderTopColor: c.line,
                }}>
                <T kind="num" muted style={{ width: 48 }}>
                  {r.year}
                </T>
                <T style={{ flex: 1 }} numberOfLines={1}>
                  {r.team}
                </T>
                <T kind="num" style={{ fontSize: 15 }}>
                  {r.w}-{r.l}
                </T>
                <T kind="small" color={r.place === 1 ? c.champ : c.muted} style={{ width: 40, textAlign: 'right', fontWeight: '700' }}>
                  {ord(r.place)}
                </T>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
    </Page>
  );
}
