import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Avatar, Card, T } from '@/components/ui';
import type { Bracket, BracketGame, Entrant } from '@/lib/bracket';
import { f1, f2, managerColor, managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useGameTime } from '@/lib/preview';
import { Space, useColors, useScheme } from '@/lib/theme';
import type { Season } from '@/lib/types';

// One bracket game: two rows (seed, manager, score), the winner in bold. Tap to open the matchup.
export function BracketGameCard({ g, width, compact }: { g: BracketGame; width?: number; compact?: boolean }) {
  const { managers } = useLeague();
  const c = useColors();
  const dark = useScheme() === 'dark';
  const playing = useGameTime();
  const row = (e: Entrant, score?: number, proj?: number, other?: Entrant) => {
    const bye = e === null;
    const isTeam = !!e && 'team' in e;
    const color = managerColor(managers, isTeam ? e.team.manager : null, c);
    const won = isTeam && g.winner?.team.espnId === e.team.espnId && !(other === null);
    const lost = isTeam && g.final && g.winner && g.winner.team.espnId !== e.team.espnId;
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: compact ? 5 : 7, paddingLeft: 6, paddingRight: Space.md, borderLeftWidth: 5, borderLeftColor: isTeam ? color : 'transparent', backgroundColor: isTeam ? color + (dark ? '33' : '1C') : c.alt, opacity: lost ? 0.5 : 1 }}>
        <T kind="small" muted style={{ width: 14, textAlign: 'right' }}>
          {isTeam ? e.seed : ''}
        </T>
        {isTeam ? <Avatar id={e.team.manager} size={22} /> : <View style={{ width: 22 }} />}
        <T style={{ flex: 1, fontWeight: won ? '800' : '500' }} muted={!isTeam} numberOfLines={1}>
          {isTeam ? managerName(managers, e.team.manager, e.team.name) : bye ? 'Bye' : (e as { from: string }).from}
        </T>
        {g.upcoming && proj ? (
          <T kind="small" muted>
            proj {f1(proj)}
          </T>
        ) : score != null && !g.upcoming ? (
          <View style={{ alignItems: 'flex-end' }}>
            <T kind="num" style={{ fontSize: 15, fontWeight: won ? '800' : '500' }}>
              {f2(score)}
            </T>
            {g.live && proj ? (
              <T muted style={{ fontSize: 10 }}>
                proj {f1(proj)}
              </T>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };
  const body = (
    <Card style={{ width, padding: 0, gap: 0 }}>
      {row(g.a, g.scoreA, g.projA, g.b)}
      <View style={{ height: 1, backgroundColor: c.edge }} />
      {row(g.b, g.scoreB, g.projB, g.a)}
      {g.live ? (
        <T kind="small" color={playing ? c.live : c.muted} style={{ fontWeight: '700', paddingHorizontal: Space.md, paddingVertical: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
          {playing ? 'Live' : 'In progress'}
        </T>
      ) : null}
    </Card>
  );
  return g.key ? <Pressable onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: g.key! } })}>{body}</Pressable> : body;
}

const COL = 196;

// Every round side by side, scrolling sideways.
export function BracketRounds({ season, b }: { season: Season; b: Bracket }) {
  const c = useColors();
  const reg = season.regularSeasonWeeks;
  const rw = season.settings?.playoffRoundWeeks || 1;
  const gameHeight = season.seasonOver ? 92 : 128; // room for a live game's projections and label
  const height = b.rounds[0].length * (gameHeight + Space.md);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.lg }} contentContainerStyle={{ paddingHorizontal: Space.lg, gap: Space.md }}>
      {b.rounds.map((games, r) => (
        <View key={r} style={{ width: COL }}>
          <T kind="kicker" color={c.champ} style={{ marginBottom: 2 }}>
            {b.names[r]}
          </T>
          <T kind="small" muted style={{ marginBottom: Space.sm }}>
            Week {reg + r * rw + 1}
            {rw > 1 ? `–${reg + (r + 1) * rw}` : ''}
          </T>
          <View style={{ height, justifyContent: 'space-around' }}>
            {games.map((g, i) => (
              <BracketGameCard key={i} g={g} width={COL} />
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
