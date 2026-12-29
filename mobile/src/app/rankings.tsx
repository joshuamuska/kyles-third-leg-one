import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { RankRow } from '@/components/cards';
import { Chips, Empty, HowItWorks, More, Page } from '@/components/ui';
import { useLeague, viewed } from '@/lib/league';
import { Space } from '@/lib/theme';

function Rankings() {
  const { articles } = useLeague();
  const weeks = articles?.weeks ?? [];
  const [picked, setPicked] = useState<number | null>(null);
  const a = weeks.find((w) => w.week === picked) ?? weeks.at(-1);

  return (
    <Page>
      {a ? (
        <>
          {a.headline ? (
            <More label={`Week ${a.week} roundup`} onPress={() => router.push({ pathname: '/article/[week]', params: { week: String(a.week) } })} />
          ) : null}
          <Chips
            scroll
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
        Out of 100: all-play record 40%, points per week 35%, last three weeks 25%.
      </HowItWorks>
        </>
      ) : (
        <Empty title="No rankings yet" />
      )}
    </Page>
  );
}

export default viewed(Rankings);
