import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Bench, Lineups } from '@/components/lineups';
import { Avatar, Card, Empty, Page, Pill, Section, T } from '@/components/ui';
import { f2, managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Space, useColors } from '@/lib/theme';
import type { Side } from '@/lib/types';

function findMatchup(seasons: ReturnType<typeof useLeague>['seasons'], key: string) {
  for (const s of seasons) for (const w of s.weeks) for (const m of w.matchups) if (m.key === key) return { s, w, m };
  return null;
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
