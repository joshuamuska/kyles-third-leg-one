import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { GameCard, Table } from '@/components/cards';
import { SiteHeader } from '@/components/site-header';
import { Chips, Empty, Heading, Loading, Page, T } from '@/components/ui';
import { f2, managerName, rec, standingsSort } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { lastFinal } from '@/lib/stats';
import { Space } from '@/lib/theme';

// "This season": standings, then every game of the chosen week with its recap and lineups.
export default function Live() {
  const { season, managers } = useLeague();
  const me = useMe();
  const params = useLocalSearchParams<{ week?: string }>();
  const [picked, setPicked] = useState<number | null>(null);

  if (!season) {
    return (
      <Page header={<SiteHeader active="live" />}>
        <Loading />
      </Page>
    );
  }

  const done = lastFinal(season);
  const week = picked ?? (params.week ? Number(params.week) : (done?.week ?? season.currentWeek));
  const w = season.weeks.find((x) => x.week === week);
  const teams = [...season.teams].sort(standingsSort);
  const updated = new Date(season.updated.replace(/\+00:00$/, 'Z'));

  return (
    <Page header={<SiteHeader active="live" />} footnote>
      <Heading
        big
        title={`${season.season} season`}
        lede={
          season.seasonOver
            ? 'Final standings.'
            : `Standings after week ${done?.week ?? 0}. Top ${season.playoffTeams} make the playoffs.`
        }
        action={
          <T kind="small" muted>
            Last updated from ESPN{' '}
            {updated.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
          </T>
        }
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.xl }} contentContainerStyle={{ paddingHorizontal: Space.xl }}>
        <View style={{ width: 560 }}>
          <Table
            head={['Seed', 'Manager', 'Team', 'Record', 'PF', 'PA']}
            widths={[38, 90, 'flex', 58, 74, 74]}
            align={['right', 'left', 'left', 'right', 'right', 'right']}
            rows={teams.map((t, i) => [
              t.seed || i + 1,
              managerName(managers, t.manager, t.owner),
              t.name.trim(),
              rec(t),
              f2(t.pf),
              f2(t.pa),
            ])}
            highlight={(i) => teams[i].manager === me.id}
            onPressRow={(i) => {
              const id = teams[i].manager;
              if (id) router.push({ pathname: '/manager/[id]', params: { id } });
            }}
          />
        </View>
      </ScrollView>

      <View style={{ gap: Space.lg }}>
        <T kind="h2" style={{ fontSize: 36, lineHeight: 36 }}>
          {w?.playoff ? 'Playoffs, week' : 'Week'} {week}
        </T>
        <Chips
          round
          options={season.weeks.map((x) => ({ key: x.week, label: String(x.week) }))}
          value={week}
          onChange={setPicked}
        />
        {w && w.matchups.length ? (
          w.matchups.map((m) => <GameCard key={m.key} m={m} />)
        ) : (
          <Empty title="No games this week" />
        )}
      </View>
    </Page>
  );
}
