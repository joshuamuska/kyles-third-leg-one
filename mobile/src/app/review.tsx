import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { SeasonReview } from '@/components/season-review';
import { Avatar, Empty, Page, T } from '@/components/ui';
import { managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Space } from '@/lib/theme';

// Any manager's finished season, from the season list on his page.
export default function ReviewScreen() {
  const { id, year } = useLocalSearchParams<{ id: string; year: string }>();
  const { seasons, managers, setViewYear } = useLeague();
  const season = seasons.find((s) => String(s.season) === year);
  // The draft, rankings and player pages opened from here show the same season.
  useEffect(() => {
    if (season) setViewYear(season.season);
  }, [season, setViewYear]);
  const team = season?.teams.find((t) => t.manager === id);
  if (!season || !team)
    return (
      <Page>
        <Empty title="Season not found" />
      </Page>
    );
  return (
    <Page>
      <Stack.Screen options={{ title: String(season.season) }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
        <Avatar id={id} size={52} />
        <View style={{ flex: 1 }}>
          <T kind="title" style={{ fontSize: 28 }} numberOfLines={1} adjustsFontSizeToFit>
            {team.name.trim()}
          </T>
          <T muted>{managerName(managers, id, team.owner)}</T>
        </View>
      </View>
      <SeasonReview season={season} id={id} />
    </Page>
  );
}
