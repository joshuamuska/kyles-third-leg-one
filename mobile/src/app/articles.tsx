import { router } from 'expo-router';
import { View } from 'react-native';

import { SiteHeader } from '@/components/site-header';
import { Card, Empty, Heading, Kicker, Page, T } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { Space, useColors } from '@/lib/theme';

export default function Articles() {
  const { articles } = useLeague();
  const c = useColors();
  const list = (articles?.weeks ?? []).filter((a) => a.headline).reverse();
  return (
    <Page header={<SiteHeader active="articles" />} footnote>
      <Heading
        big
        title="Articles"
        lede="A roundup after every week: the results, the lineup calls that decided games, and the new power rankings."
      />
      {list.length ? (
        <View style={{ gap: Space.lg }}>
          {list.map((a, i) => (
            <Card
              key={a.week}
              featured={i === 0}
              style={{ padding: Space.xl, gap: Space.md }}
              onPress={() => router.push({ pathname: '/article/[week]', params: { week: String(a.week) } })}>
              <Kicker label={`Week ${a.week} roundup`} color={i === 0 ? c.onTurf : undefined} />
              <T kind="display" color={i === 0 ? c.onTurf : undefined} style={{ fontSize: i === 0 ? 36 : 28, lineHeight: i === 0 ? 36 : 29 }}>
                {a.headline}
              </T>
              {a.subtitle ? (
                <T color={i === 0 ? '#C9D4E5' : c.muted} style={{ fontSize: 15, lineHeight: 22 }}>
                  {a.subtitle}
                </T>
              ) : null}
              <T color={i === 0 ? c.onTurf : c.accentText} style={{ fontWeight: '700' }}>
                Read it →
              </T>
            </Card>
          ))}
        </View>
      ) : (
        <Empty title="No articles yet" body="A roundup is written after each week finishes." />
      )}
    </Page>
  );
}
