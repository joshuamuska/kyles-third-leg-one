import { router } from 'expo-router';
import { Trophy } from '@/components/trophy';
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
  const po = usePlayoffs();
  if (!po || po.b.champion) return null;
  const { season, b, now } = po;
  const start = b.rounds[0].findIndex((g) => [g.a, g.b].some((e) => isTeam(e) && e.team.manager === myId));
  if (start < 0) return null;
  const rw = season.settings?.playoffRoundWeeks || 1;

  const steps: Step[] = [];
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
    steps.push({ name: SHORT[b.names[r]] ?? b.names[r], when: r === now ? 'Now' : won ? 'Done' : `Week ${w}`, vs, on: r === now, go });
  }

  return <Strip title="Road to the title" steps={steps} gold />;
}

type Step = { name: string; when: string; vs: string; on: boolean; go?: () => void };

// Three small boxes, one per playoff week: gold on the way to the title, gray once you're out.
function Strip({ title, steps, gold }: { title: string; steps: Step[]; gold?: boolean }) {
  const c = useColors();
  const [fill, onFill, line, soft, text] = gold ? [c.gold, '#1A1300', c.goldLine, c.goldSoft, c.champ] : [c.muted, c.bg, c.line, c.alt, c.text];
  return (
    <View style={{ gap: Space.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T kind="h2" color={gold ? c.champ : c.text} accessibilityRole="header">
          {title}
        </T>
        <More label="Bracket" color={gold ? c.champ : c.muted} onPress={() => router.push('/bracket')} />
      </View>
      <View style={{ flexDirection: 'row', gap: Space.sm }}>
        {steps.map((s, i) => {
          const col = s.on ? onFill : text;
          return (
            <Pressable
              key={i}
              accessibilityRole={s.go ? 'button' : undefined}
              disabled={!s.go}
              onPress={s.go}
              style={({ pressed }) => ({ flex: 1, padding: 11, borderRadius: Radius.md, borderWidth: 1, borderColor: s.on ? fill : line, backgroundColor: s.on ? fill : soft, opacity: pressed ? 0.6 : 1 })}>
              <T kind="small" color={col} style={{ fontWeight: '700' }}>
                {s.when}
              </T>
              <T color={col} style={{ fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit>
                {s.name}
              </T>
              <T kind="small" color={col} numberOfLines={1}>
                {s.vs}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// For a manager who missed the playoffs or got knocked out: his games through the last week.
export function YourFinish({ myId }: { myId: string }) {
  const { managers } = useLeague();
  const po = usePlayoffs();
  if (!po || po.b.champion) return null;
  const { season, b } = po;
  const rw = season.settings?.playoffRoundWeeks || 1;
  const mine = (e: Entrant) => isTeam(e) && e.team.manager === myId;
  const lost = b.rounds.some((r) => r.some((g) => g.final && g.a && g.b && (mine(g.a) || mine(g.b)) && !mine(g.winner ?? null)));
  const inBracket = b.rounds[0].some((g) => mine(g.a) || mine(g.b));
  if (inBracket && !lost) return null; // still on the road to the title

  const steps: Step[] = [];
  const last = season.regularSeasonWeeks + b.rounds.length * rw;
  for (let n = season.regularSeasonWeeks + 1; n <= last; n++) {
    const m = season.weeks.find((w) => w.week === n)?.matchups.find((x) => x.home.manager === myId || x.away?.manager === myId);
    const when = n === season.currentWeek && !m?.final ? 'Now' : n < season.currentWeek || m?.final ? 'Done' : `Week ${n}`;
    if (!m) {
      const past = n < season.currentWeek;
      steps.push({ name: past ? 'Bye' : n === last ? 'Final place' : 'Consolation', when, vs: past ? 'No game' : 'To be decided', on: false });
      continue;
    }
    const [me, foe] = m.home.manager === myId ? [m.home, m.away] : [m.away!, m.home];
    const r = Math.floor((n - season.regularSeasonWeeks - 1) / rw);
    const name = m.type === 'WINNERS_BRACKET' ? (SHORT[b.names[r]] ?? b.names[r]) : 'Consolation';
    const word = !m.final ? 'vs' : foe && me.score < foe.score ? 'Lost to' : foe && me.score > foe.score ? 'Beat' : 'Tied';
    steps.push({ name, when, vs: foe ? `${word} ${managerName(managers, foe.manager, foe.name)}` : 'Bye', on: when === 'Now', go: () => router.push({ pathname: '/matchup/[key]', params: { key: m.key } }) });
  }
  return <Strip title="Your finish" steps={steps} />;
}

// This round's bracket games in a gold-outlined box, leaving out the one on the card above it.
export function PlayoffsBox({ skip }: { skip?: string }) {
  const { managers } = useLeague();
  const c = useColors();
  const po = usePlayoffs();
  if (!po) return null;
  const { b, now } = po;
  const round = b.rounds[now].filter((g) => g.a && g.b);
  const games = round.filter((g) => !g.key || g.key !== skip);
  const byes = b.rounds[now].filter((g) => !g.a || !g.b).flatMap((g) => (g.winner ? [g.winner] : []));
  const nm = (e: Entrant) => (isTeam(e) ? managerName(managers, e.team.manager, e.team.name) : e ? e.from : 'Bye');
  const champ = b.champion;
  if (!games.length && !champ) return null;
  const others = games.length < round.length;
  const title = !others ? b.names[now] : games.length === 1 ? `Other ${b.names[now].toLowerCase().replace(/finals$/, 'final')}` : `Other ${b.names[now].toLowerCase()}`;
  return (
    <View style={{ borderRadius: 20, borderWidth: 1.5, borderColor: c.goldLine, backgroundColor: c.goldSoft, padding: Space.lg, gap: 14 }}>
      <Pressable accessibilityRole="button" onPress={() => router.push('/bracket')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}>
          <Trophy size={19} color="#3A2A00" />
        </View>
        <T kind="name" style={{ flex: 1 }} numberOfLines={1}>
          {champ ? `${managerName(managers, champ.team.manager, champ.team.name)} wins it all` : title}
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
