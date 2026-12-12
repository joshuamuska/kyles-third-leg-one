import { Stack, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Avatar, Card, Empty, Page, Section, T } from '@/components/ui';
import { managerName, rec } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Space, useColors } from '@/lib/theme';

export default function ArticleScreen() {
  const { week } = useLocalSearchParams<{ week: string }>();
  const { articles, managers, season } = useLeague();
  const c = useColors();
  const a = articles?.weeks.find((x) => String(x.week) === week);

  if (!a) {
    return (
      <Page>
        <Stack.Screen options={{ title: `Week ${week}` }} />
        <Empty title="This roundup isn't here yet" body="Pull down to refresh." />
      </Page>
    );
  }

  return (
    <Page kicker={`${season?.season ?? ''} · Week ${a.week}`} title={a.headline ?? `Week ${a.week}`}>
      <Stack.Screen options={{ title: `Week ${a.week}` }} />
      {a.subtitle ? (
        <T muted style={{ fontSize: 18, lineHeight: 25 }}>
          {a.subtitle}
        </T>
      ) : null}
      <View style={{ gap: Space.md }}>
        {(a.paragraphs ?? []).map((p, i) => (
          <T key={i} style={{ fontSize: 17, lineHeight: 26 }}>
            {p}
          </T>
        ))}
        {!a.paragraphs?.length ? <T muted>The write-up for this week hasn’t been published yet.</T> : null}
      </View>

      <Section title="Power rankings">
        <View style={{ gap: Space.md }}>
          {a.rankings.map((r) => {
            const move = r.prev ? r.prev - r.rank : 0;
            return (
              <Card
                key={r.espnId}
                onPress={() => r.manager && router.push({ pathname: '/manager/[id]', params: { id: r.manager } })}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
                  <T kind="h2" style={{ width: 30 }}>
                    {r.rank}
                  </T>
                  <Avatar id={r.manager} size={30} />
                  <View style={{ flex: 1 }}>
                    <T kind="h3">{managerName(managers, r.manager, r.name)}</T>
                    <T kind="small" muted>
                      {r.name.trim()} · {rec(r)}
                    </T>
                  </View>
                  <T kind="small" color={move > 0 ? c.up : move < 0 ? c.down : c.muted} style={{ fontWeight: '700' }}>
                    {move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : '–'}
                  </T>
                </View>
                {a.roasts?.[String(r.espnId)] ? <T kind="small">{a.roasts[String(r.espnId)]}</T> : null}
              </Card>
            );
          })}
        </View>
      </Section>
    </Page>
  );
}
