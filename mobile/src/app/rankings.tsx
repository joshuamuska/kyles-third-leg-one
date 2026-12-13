import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { RankRow } from '@/components/cards';
import { SiteHeader } from '@/components/site-header';
import { Chips, Empty, Heading, Page, T } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { Space } from '@/lib/theme';

export default function Rankings() {
  const { articles, season } = useLeague();
  const weeks = articles?.weeks ?? [];
  const [picked, setPicked] = useState<number | null>(null);
  const a = weeks.find((w) => w.week === picked) ?? weeks.at(-1);

  return (
    <Page header={<SiteHeader active="rankings" />} footnote>
      {a ? (
        <>
          <Heading
            big
            kicker={`${season?.season ?? ''} season`}
            title={`Power rankings after week ${a.week}`}
            lede={
              <T muted>
                Built from every week so far: 40% all-play record (each week’s score against every other team), 35% points
                per week and 25% average over the last three weeks.
                {a.headline ? (
                  <>
                    {' '}
                    Read the{' '}
                    <T
                      muted
                      style={{ textDecorationLine: 'underline' }}
                      onPress={() => router.push({ pathname: '/article/[week]', params: { week: String(a.week) } })}>
                      week {a.week} roundup
                    </T>
                    .
                  </>
                ) : null}
              </T>
            }
          />
          <Chips
            options={weeks.map((w) => ({ key: w.week, label: `Week ${w.week}` }))}
            value={a.week}
            onChange={setPicked}
          />
          <View style={{ gap: Space.md }}>
            {a.rankings.map((r) => (
              <RankRow key={r.espnId} r={r} blurb={a.roasts?.[String(r.espnId)]} />
            ))}
          </View>
          <T kind="small" muted>
            Movement compares with the week before. Score is out of 100.
          </T>
        </>
      ) : (
        <>
          <Heading big title="Power rankings" />
          <Empty title="No rankings yet" body="They start after week 1." />
        </>
      )}
    </Page>
  );
}
