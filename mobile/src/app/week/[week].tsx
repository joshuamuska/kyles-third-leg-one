import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { MatchupCard } from '@/components/matchup-card';
import { Empty, Page, T } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { Space } from '@/lib/theme';

export default function WeekScreen() {
  const { week } = useLocalSearchParams<{ week: string }>();
  const { season } = useLeague();
  const me = useMe();
  const w = season?.weeks.find((x) => String(x.week) === week);

  return (
    <Page kicker={`${season?.season ?? ''}${w?.playoff ? ' · Playoffs' : ''}`} title={`Week ${week}`}>
      <Stack.Screen options={{ title: `Week ${week}` }} />
      {w ? (
        <View style={{ gap: Space.md }}>
          {w.matchups.map((m) => (
            <View key={m.key} style={{ gap: Space.sm }}>
              <MatchupCard m={m} mine={!!me.id && (m.home.manager === me.id || m.away?.manager === me.id)} />
              {m.recap ? (
                <T kind="small" muted numberOfLines={3} style={{ paddingHorizontal: Space.sm }}>
                  {m.recap}
                </T>
              ) : null}
            </View>
          ))}
        </View>
      ) : (
        <Empty title="No games for this week" />
      )}
    </Page>
  );
}
