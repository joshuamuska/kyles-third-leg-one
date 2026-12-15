import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Card, T } from '@/components/ui';
import type { BracketGame, Entrant } from '@/lib/bracket';
import { f1, f2, managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Space, useColors } from '@/lib/theme';

// One bracket game: two rows (seed, manager, score), the winner in bold. Tap to open the matchup.
export function BracketGameCard({ g, width, compact }: { g: BracketGame; width?: number; compact?: boolean }) {
  const { managers } = useLeague();
  const c = useColors();
  const row = (e: Entrant, score?: number, proj?: number, other?: Entrant) => {
    const bye = e === null;
    const isTeam = !!e && 'team' in e;
    const won = isTeam && g.winner?.team.espnId === e.team.espnId && !(other === null);
    const lost = isTeam && g.final && g.winner && g.winner.team.espnId !== e.team.espnId;
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: compact ? 5 : 7, opacity: lost ? 0.5 : 1 }}>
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
    <Card style={{ width, paddingVertical: 4, paddingHorizontal: Space.md, gap: 0 }}>
      {row(g.a, g.scoreA, g.projA, g.b)}
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
      {row(g.b, g.scoreB, g.projB, g.a)}
      {g.live ? (
        <T kind="small" color={c.accentText} style={{ fontWeight: '700', paddingBottom: 4 }}>
          Live
        </T>
      ) : null}
    </Card>
  );
  return g.key ? <Pressable onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: g.key! } })}>{body}</Pressable> : body;
}
