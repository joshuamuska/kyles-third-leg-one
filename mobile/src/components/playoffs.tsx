import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { More, T } from '@/components/ui';
import { buildBracket, type Bracket, type BracketGame, type Entrant } from '@/lib/bracket';
import { f2, managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Radius, Space, useColors } from '@/lib/theme';
import type { Season } from '@/lib/types';

const isTeam = (e: Entrant): e is Extract<Entrant, { team: unknown }> => !!e && 'team' in e;
const SHORT: Record<string, string> = { Quarterfinals: 'Quarters', Semifinals: 'Semis', Championship: 'Final' };

export function currentRound(season: Season, b: Bracket): number {
  const rw = season.settings?.playoffRoundWeeks || 1;
  if (season.seasonOver) return b.rounds.length - 1;
  return Math.min(b.rounds.length - 1, Math.max(0, Math.floor((season.currentWeek - season.regularSeasonWeeks - 1) / rw)));
}

export function usePlayoffs() {
  const { season } = useLeague();
  return useMemo(() => {
    const b = buildBracket(season);
    return season && b && !b.projected ? { season, b, now: currentRound(season, b) } : null;
  }, [season]);
}

// The signed-in manager's path through the bracket: one box per round. Gone once they're out.
export function RoadToTitle({ myId }: { myId: string }) {
  const { managers } = useLeague();
  const c = useColors();
  const po = usePlayoffs();
  if (!po || po.b.champion) return null;
  const { season, b, now } = po;
  const start = b.rounds[0].findIndex((g) => [g.a, g.b].some((e) => isTeam(e) && e.team.manager === myId));
  if (start < 0) return null;
  const rw = season.settings?.playoffRoundWeeks || 1;

  const steps: { name: string; when: string; vs: string; on: boolean; go: () => void }[] = [];
  for (let r = 0, i = start; r < b.rounds.length; r++, i = Math.floor(i / 2)) {
    const g: BracketGame = b.rounds[r][i];
    if (g.final && g.winner && g.winner.team.manager !== myId) return null; // knocked out
    // The first round is wherever the bracket put me; after that, even games feed the top half.
    const top = r === 0 ? isTeam(g.a) && g.a.team.manager === myId : Math.floor(start / 2 ** (r - 1)) % 2 === 0;
    const foe = top ? g.b : g.a;
    const won = g.final && !!g.winner;
    const vs = !foe
      ? 'Bye'
      : isTeam(foe)
        ? `${won ? 'Beat' : 'vs'} ${managerName(managers, foe.team.manager, foe.team.name)}${won ? '' : ` (${foe.seed})`}`
        : r === b.rounds.length - 1
          ? 'The title'
          : `vs ${foe.from.replace('Winner of ', '')} winner`;
    const w = season.regularSeasonWeeks + r * rw + 1;
    // A game that exists opens its matchup; a known next opponent opens a preview; the final (or an
    // opponent still to be decided) opens the bracket.
    const go = () => {
      if (g.key) router.push({ pathname: '/matchup/[key]', params: { key: g.key } });
      else if (isTeam(foe) && r < b.rounds.length - 1) router.push({ pathname: '/preview', params: { week: String(w), foe: String(foe.team.espnId) } });
      else router.push('/bracket');
    };
    steps.push({ name: SHORT[b.names[r]] ?? b.names[r], when: r === now ? 'NOW' : won ? 'DONE' : `WEEK ${w}`, vs, on: r === now, go });
  }

  return (
    <View style={{ gap: Space.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T kind="h2" color={c.champ} accessibilityRole="header">
          ROAD TO THE TITLE
        </T>
        <More label="Bracket" color={c.champ} onPress={() => router.push('/bracket')} />
      </View>
      <View style={{ flexDirection: 'row', gap: Space.sm }}>
        {steps.map((s) => {
          const col = s.on ? '#1A1300' : c.champ;
          return (
            <Pressable
              key={s.name}
              accessibilityRole="button"
              onPress={s.go}
              style={({ pressed }) => ({ flex: 1, padding: 11, borderRadius: Radius.md, borderWidth: 1, borderColor: s.on ? c.gold : c.goldLine, backgroundColor: s.on ? c.gold : c.goldSoft, opacity: pressed ? 0.6 : 1 })}>
              <T kind="display" color={col} style={{ fontSize: 12.5, letterSpacing: 1 }}>
                {s.when}
              </T>
              <T color={col} style={{ fontWeight: '700', fontSize: 14.5 }} numberOfLines={1}>
                {s.name}
              </T>
              <T kind="small" color={col} numberOfLines={1} style={{ fontSize: 12.5 }}>
                {s.vs}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// This round's bracket games in a gold-outlined box.
export function PlayoffsBox() {
  const { managers } = useLeague();
  const c = useColors();
  const po = usePlayoffs();
  if (!po) return null;
  const { b, now } = po;
  const games = b.rounds[now].filter((g) => g.a && g.b);
  const byes = b.rounds[now].filter((g) => !g.a || !g.b).flatMap((g) => (g.winner ? [g.winner] : []));
  const nm = (e: Entrant) => (isTeam(e) ? managerName(managers, e.team.manager, e.team.name) : e ? e.from : 'Bye');
  const champ = b.champion;
  return (
    <View style={{ borderRadius: 20, borderWidth: 1.5, borderColor: c.goldLine, backgroundColor: c.goldSoft, padding: Space.lg, gap: 14 }}>
      <Pressable accessibilityRole="button" onPress={() => router.push('/bracket')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}>
          <SymbolView name="trophy.fill" size={19} tintColor="#3A2A00" fallback={<T style={{ fontSize: 17 }}>🏆</T>} />
        </View>
        <T kind="display" style={{ flex: 1 }} numberOfLines={1}>
          {champ ? `${managerName(managers, champ.team.manager, champ.team.name)} wins it all` : b.names[now]}
        </T>
        <T color={c.champ}>›</T>
      </Pressable>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {games.map((g, i) => {
          const aFirst = (g.scoreA ?? 0) >= (g.scoreB ?? 0);
          const rows: [Entrant, number | undefined][] = aFirst ? [[g.a, g.scoreA], [g.b, g.scoreB]] : [[g.b, g.scoreB], [g.a, g.scoreA]];
          const started = !g.upcoming && g.scoreA != null;
          return (
            <Pressable
              key={i}
              disabled={!g.key}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: g.key! } })}
              style={({ pressed }) => ({ flexGrow: 1, flexBasis: '45%', backgroundColor: c.surface, borderRadius: 14, padding: Space.md, gap: 2, opacity: pressed ? 0.7 : 1 })}>
              <T kind="small" color={c.champ} style={{ fontWeight: '700', fontSize: 12 }}>
                {isTeam(g.a) && isTeam(g.b) ? `${g.a.seed} vs ${g.b.seed}` : 'To be decided'}
              </T>
              {rows.map(([e, s], j) => (
                <View key={j} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
                  <T numberOfLines={1} muted={started && !!j} style={{ flexShrink: 1, fontWeight: started && j ? '400' : '700' }}>
                    {nm(e)}
                  </T>
                  {started && s != null ? (
                    <T muted={!!j} style={{ fontWeight: j ? '400' : '700', fontVariant: ['tabular-nums'] }}>
                      {f2(s)}
                    </T>
                  ) : null}
                </View>
              ))}
            </Pressable>
          );
        })}
      </View>
      {byes.length ? (
        <T kind="small" color={c.champ}>
          {byes.map(nm).join(' and ')} {byes.length > 1 ? 'wait' : 'waits'} in the {(b.names[now + 1] ?? 'next round').toLowerCase()}
        </T>
      ) : null}
    </View>
  );
}
