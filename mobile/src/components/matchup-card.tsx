import { router } from 'expo-router';
import { View } from 'react-native';

import { Avatar, Card, Pill, T } from '@/components/ui';
import { f2, managerName, teamName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Space, useColors } from '@/lib/theme';
import type { Matchup, Side } from '@/lib/types';

function Row({ side, win, M }: { side: Side; win: boolean; M: ReturnType<typeof useLeague>['managers'] }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
      <Avatar id={side.manager} size={34} />
      <View style={{ flex: 1 }}>
        <T kind="h3" numberOfLines={1}>
          {managerName(M, side.manager, side.name)}
        </T>
        <T kind="small" muted numberOfLines={1}>
          {teamName(side)}
        </T>
      </View>
      <T kind="num" style={{ fontSize: 20, fontWeight: win ? '800' : '500' }} color={win ? c.text : c.muted}>
        {f2(side.score)}
      </T>
    </View>
  );
}

export function MatchupCard({ m, mine }: { m: Matchup; mine?: boolean }) {
  const { managers } = useLeague();
  const c = useColors();
  const away = m.away;
  const homeWin = !!away && m.home.score > away.score;
  const awayWin = !!away && away.score > m.home.score;
  return (
    <Card onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: m.key } })}>
      <View style={{ flexDirection: 'row', gap: Space.sm, alignItems: 'center' }}>
        <Pill label={m.final ? 'FINAL' : 'IN PROGRESS'} color={m.final ? c.turf : c.accent} />
        {m.playoff ? <Pill label="PLAYOFFS" color={c.champ} /> : null}
        {mine ? <Pill label="YOUR GAME" color={c.up} /> : null}
      </View>
      <Row side={m.home} win={m.final && homeWin} M={managers} />
      {away ? <Row side={away} win={m.final && awayWin} M={managers} /> : <T muted>Bye week</T>}
    </Card>
  );
}
