import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { RankRow } from '@/components/cards';
import { Chips, Empty, Heading, HowItWorks, More, Page } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { Space } from '@/lib/theme';

export default function Rankings() {
  const { articles, season } = useLeague();
  const weeks = articles?.weeks ?? [];
  const [picked, setPicked] = useState<number | null>(null);
  const a = weeks.find((w) => w.week === picked) ?? weeks.at(-1);

  return (
    <Page footnote>
      {a ? (
        <>
          <Heading
            big
            kicker={`${season?.season ?? ''} season`}
            title={`Power rankings after week ${a.week}`}
            action={
              a.headline ? (
                <More label={`Week ${a.week} roundup`} onPress={() => router.push({ pathname: '/article/[week]', params: { week: String(a.week) } })} />
              ) : undefined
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
          <HowItWorks>
            Score is out of 100: 40% all-play record (each week’s score against every other team), 35% points per week and 25% the
            last three weeks. Arrows compare with the week before.
          </HowItWorks>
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
