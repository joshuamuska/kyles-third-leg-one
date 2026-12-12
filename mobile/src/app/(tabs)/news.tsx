import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Card, Divider, Empty, LinkRow, Loading, Page, Segments, T } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { Space, useColors } from '@/lib/theme';

type Tab = 'roundups' | 'recaps';

export default function News() {
  const { season, articles } = useLeague();
  const c = useColors();
  const [tab, setTab] = useState<Tab>('roundups');

  if (!season) {
    return (
      <Page title="News">
        <Loading />
      </Page>
    );
  }

  const roundups = (articles?.weeks ?? []).filter((a) => a.headline).reverse();
  const weeks = [...season.weeks].reverse();

  return (
    <Page kicker={`${season.season} season`} title="News">
      <Segments
        options={[
          { key: 'roundups', label: 'Weekly roundups' },
          { key: 'recaps', label: 'Game recaps' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'roundups' ? (
        roundups.length ? (
          <View style={{ gap: Space.md }}>
            {roundups.map((a) => (
              <Card
                key={a.week}
                onPress={() => router.push({ pathname: '/article/[week]', params: { week: String(a.week) } })}>
                <T kind="kicker" color={c.accentText}>
                  Week {a.week}
                </T>
                <T kind="h3" style={{ fontSize: 19 }}>
                  {a.headline}
                </T>
                {a.subtitle ? (
                  <T kind="small" muted numberOfLines={3}>
                    {a.subtitle}
                  </T>
                ) : null}
              </Card>
            ))}
          </View>
        ) : (
          <Empty title="No roundups yet" body="A roundup is written after each week finishes." />
        )
      ) : (
        <Card style={{ paddingVertical: Space.xs, gap: 0 }}>
          {weeks.map((w, i) => (
            <View key={w.week}>
              {i ? <Divider /> : null}
              <LinkRow
                label={`${w.playoff ? 'Playoffs · ' : ''}Week ${w.week}`}
                detail={w.final ? `${w.matchups.filter((m) => m.recap).length} recaps` : 'In progress'}
                onPress={() => router.push({ pathname: '/week/[week]', params: { week: String(w.week) } })}
              />
            </View>
          ))}
        </Card>
      )}
    </Page>
  );
}
