import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { DropCap, RankRow } from '@/components/cards';
import { Empty, Heading, Kicker, Page, T } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { Space, useColors } from '@/lib/theme';

export default function ArticleScreen() {
  const { week } = useLocalSearchParams<{ week: string }>();
  const { articles, season } = useLeague();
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
  const paras = a.paragraphs ?? [];

  return (
    <Page footnote>
      <Stack.Screen options={{ title: `Week ${a.week} roundup` }} />
      <View style={{ gap: Space.md }}>
        <Kicker label={`Week ${a.week} roundup · ${season?.season ?? ''}`} />
        <T kind="title" style={{ fontSize: 44, lineHeight: 42 }}>
          {a.headline ?? `Week ${a.week}`}
        </T>
        <View style={{ height: 5, backgroundColor: c.accent, width: 64 }} />
        {a.subtitle ? <T style={{ fontWeight: '700', fontSize: 19, lineHeight: 27 }}>{a.subtitle}</T> : null}
      </View>
      <View style={{ gap: Space.lg }}>
        {paras.map((p, i) =>
          i === 0 ? (
            <DropCap key={i} text={p} />
          ) : (
            <T key={i} style={{ fontSize: 16.5, lineHeight: 25 }}>
              {p}
            </T>
          ),
        )}
        {!paras.length ? <T muted>The write-up for this week hasn’t been published yet.</T> : null}
      </View>

      <View style={{ gap: Space.md }}>
        <Heading kicker={`After week ${a.week}`} title="Power rankings" />
        {a.rankings.map((r) => (
          <RankRow key={r.espnId} r={r} blurb={a.roasts?.[String(r.espnId)]} />
        ))}
      </View>
    </Page>
  );
}
