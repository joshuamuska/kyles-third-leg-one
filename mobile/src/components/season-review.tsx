import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { roundName } from '@/components/game-hero';
import { PlayerName, PlayerPress } from '@/components/player-link';
import { TrophyPicture } from '@/components/trophy';
import { Avatar, Card, Heading, LinkRow, More, PlayerImage, Segments, Stat, T } from '@/components/ui';
import { f1, f2, managerName, ord, rec, slotName, slotRank } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Space, useColors, useStripes } from '@/lib/theme';
import type { FinalPlayer, Season, Side } from '@/lib/types';

// One manager's finished season: the result, best and worst weeks, his players, every game, both
// rosters and every move. My team shows it between seasons; any manager's any season opens it too.

const HOW: Record<string, string> = { waiver: 'waivers', fa: 'free agent', trade: 'trade' };
const howLine = (p: FinalPlayer) => (p.how === 'draft' && p.round ? `round ${p.round}` : p.how ? HOW[p.how] : '');

type Starter = { id: number | null; name: string; pos: string; nfl: string; pts: number; starts: number };

function starters(sides: Side[]): Starter[] {
  const by = new Map<string, Starter>();
  for (const s of sides)
    for (const p of s.starters) {
      const k = String(p.id ?? p.name);
      const row = by.get(k) ?? { id: p.id, name: p.name, pos: p.pos, nfl: p.nfl, pts: 0, starts: 0 };
      by.set(k, { ...row, nfl: p.nfl, pts: row.pts + p.pts, starts: row.starts + 1 });
    }
  return [...by.values()].sort((a, b) => b.pts - a.pts);
}

export function SeasonReview({ season, id }: { season: Season; id: string }) {
  const { managers } = useLeague();
  const c = useColors();
  const stripe = useStripes();
  const [all, setAll] = useState({ players: false, moves: false });
  const [which, setWhich] = useState<'final' | 'draft'>('final');
  const team = season.teams.find((t) => t.manager === id);

  const games = useMemo(
    () =>
      season.weeks.flatMap((w) =>
        w.matchups
          .filter((m) => m.final && (m.home.manager === id || m.away?.manager === id))
          .map((m) => ({ w: w.week, m, me: m.home.manager === id ? m.home : m.away!, opp: m.home.manager === id ? m.away : m.home, round: w.playoff ? roundName(season, w.week, m) : '' })),
      ),
    [season, id],
  );
  const players = useMemo(() => starters(games.map((g) => g.me)), [games]);
  if (!team) return null;

  const open = (key: string) => () => router.push({ pathname: '/matchup/[key]', params: { key } });
  const byScore = [...games].sort((a, b) => b.me.score - a.me.score);
  const weeks = byScore.length ? [['Best week', byScore[0]] as const, ['Worst week', byScore[byScore.length - 1]] as const] : [];
  const pfRank = 1 + season.teams.filter((t) => t.pf > team.pf).length;
  const champ = team.final === 1;
  const word = (g: (typeof games)[number]) => (!g.opp ? 'Bye' : g.me.score > g.opp.score ? 'W' : g.me.score < g.opp.score ? 'L' : 'T');
  const versus = (g: (typeof games)[number]) => (g.opp ? managerName(managers, g.opp.manager, g.opp.name) : 'Bye');

  const final = season.finalRosters?.find((r) => r.espnId === team.espnId)?.players ?? [];
  const drafted = season.draftRosters?.find((r) => r.espnId === team.espnId)?.players ?? [];
  const order = (s: string) => (s === 'BE' ? 50 : s === 'IR' ? 60 : slotRank(s));
  const roster: { id: number; name: string; pos: string; nfl: string; tag: string; sub: string; pts?: number }[] =
    which === 'final'
      ? [...final]
          .sort((a, b) => order(a.slot) - order(b.slot) || b.pts - a.pts)
          .map((p) => ({ ...p, tag: p.slot === 'BE' ? p.pos : slotName(p.slot).replace('D/ST', 'DEF'), sub: howLine(p) }))
      : drafted.map((p) => ({ ...p, tag: p.pos.replace('D/ST', 'DEF'), sub: p.round ? `round ${p.round}` : '' }));
  const moves = (season.transactions ?? []).filter((x) => x.moves.some((m) => m.team === team.espnId || m.to === team.espnId || m.from === team.espnId));

  return (
    <>
      <Card style={{ gap: Space.lg, ...(champ ? { backgroundColor: c.goldSoft, borderColor: c.goldLine } : null) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexShrink: 1 }}>
            <T kind="display" style={{ fontSize: 40 }} accessibilityRole="header">
              {champ ? 'Champion' : team.final ? ord(team.final) : rec(team)}
            </T>
            <T muted style={{ fontWeight: '600' }}>
              {season.season} season
            </T>
          </View>
          {champ ? (
            <View style={{ marginVertical: -6 }}>
              <TrophyPicture art="gold" width={84} />
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Stat value={rec(team)} label="Record" align="center" />
          <Stat value={team.seed ? ord(team.seed) : '–'} label="Seed" align="center" />
          <Stat value={f1(team.pf)} label="Points" align="center" />
          <Stat value={ord(pfRank)} label="Points rank" align="center" />
        </View>
      </Card>

      {weeks.length ? (
        <Card style={{ gap: 0, paddingVertical: 0 }}>
          {weeks.map(([label, g], i) => (
            <Pressable key={label} accessibilityRole="button" onPress={open(g.m.key)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: Space.md, ...stripe(i), opacity: pressed ? 0.6 : 1 })}>
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '700' }}>{label}</T>
                <T kind="small" muted>
                  Week {g.w}
                  {g.opp ? `, ${word(g) === 'W' ? 'beat' : word(g) === 'L' ? 'lost to' : 'tied'} ${versus(g)}` : ''}
                </T>
              </View>
              <T kind="display" style={{ fontSize: 24, fontVariant: ['tabular-nums'] }}>
                {f2(g.me.score)}
              </T>
            </Pressable>
          ))}
        </Card>
      ) : null}

      {players.length ? (
        <View style={{ gap: Space.md }}>
          <Heading title="Top starters" action={<More label={all.players ? 'Less' : `All ${players.length}`} color={c.muted} onPress={() => setAll({ ...all, players: !all.players })} />} />
          <Card style={{ gap: 0, paddingVertical: 0 }}>
            {players.slice(0, all.players ? undefined : 5).map((p, i) => (
              <PlayerPress key={`${p.id}${p.name}`} id={p.id} name={p.name} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: 9, ...stripe(i) }}>
                <PlayerImage p={p} size={36} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '600' }} numberOfLines={1}>
                    {p.name}
                  </T>
                  <T kind="small" muted>
                    {p.pos} · {p.starts} {p.starts === 1 ? 'start' : 'starts'}
                  </T>
                </View>
                <T kind="num" style={{ fontSize: 17 }}>
                  {f1(p.pts)}
                </T>
              </PlayerPress>
            ))}
          </Card>
        </View>
      ) : null}

      {games.length ? (
        <View style={{ gap: Space.md }}>
          <Heading title="Every game" />
          <Card style={{ gap: 0, paddingVertical: 0 }}>
            {games.map((g, i) => {
              const r = word(g);
              return (
                <Pressable key={g.m.key} accessibilityRole="button" onPress={open(g.m.key)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: 9, ...stripe(i), opacity: pressed ? 0.6 : 1 })}>
                  <T muted style={{ width: 22, fontVariant: ['tabular-nums'] }}>
                    {g.w}
                  </T>
                  <T style={{ width: 18, fontWeight: '800' }} color={r === 'W' ? c.up : r === 'L' ? c.down : c.muted}>
                    {r}
                  </T>
                  <Avatar id={g.opp?.manager} size={28} />
                  <View style={{ flex: 1 }}>
                    <T style={{ fontWeight: '600' }}>{versus(g)}</T>
                    {g.round ? (
                      <T kind="small" muted>
                        {g.round}
                      </T>
                    ) : null}
                  </View>
                  <T style={{ fontVariant: ['tabular-nums'], fontWeight: '700' }}>
                    {f2(g.me.score)}
                    {g.opp ? <T muted style={{ fontWeight: '400' }}>{`  ${f2(g.opp.score)}`}</T> : null}
                  </T>
                </Pressable>
              );
            })}
          </Card>
        </View>
      ) : null}

      {final.length || drafted.length ? (
        <View style={{ gap: Space.md }}>
          <Heading title="Roster" />
          {final.length && drafted.length ? (
            <Segments
              options={[
                { key: 'final', label: 'End of season' },
                { key: 'draft', label: 'After the draft' },
              ]}
              value={which}
              onChange={setWhich}
            />
          ) : null}
          <Card style={{ gap: 0, paddingVertical: 0 }}>
            {roster.map((p, i) => (
              <PlayerPress key={p.id} id={p.id} name={p.name} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: 9, ...stripe(i) }}>
                <T kind="small" style={{ width: 44, textAlign: 'center', fontSize: 12, fontWeight: '700', backgroundColor: c.row, borderRadius: 6, paddingVertical: 5, overflow: 'hidden' }}>
                  {p.tag}
                </T>
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '600' }} numberOfLines={1}>
                    {p.name}
                  </T>
                  <T kind="small" muted>
                    {[p.nfl, p.sub].filter(Boolean).join(' · ')}
                  </T>
                </View>
                {p.pts != null ? (
                  <T kind="num" style={{ fontSize: 15 }}>
                    {f1(p.pts)}
                  </T>
                ) : null}
              </PlayerPress>
            ))}
          </Card>
        </View>
      ) : null}

      {moves.length ? (
        <View style={{ gap: Space.md }}>
          <Heading title="Moves" action={<More label={all.moves ? 'Less' : `All ${moves.length}`} color={c.muted} onPress={() => setAll({ ...all, moves: !all.moves })} />} />
          <Card style={{ gap: 0, paddingVertical: 0 }}>
            {moves.slice(0, all.moves ? undefined : 3).map((x, i) => (
              <View key={x.id} style={{ paddingVertical: 10, ...stripe(i), gap: 2 }}>
                <T kind="small" muted>
                  {new Date(x.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ·{' '}
                  {x.types.includes('trade') ? 'Trade' : x.types.includes('waiver') ? 'Waivers' : 'Free agent'}
                </T>
                <T style={{ fontSize: 15, lineHeight: 21 }}>
                  {x.moves
                    .filter((m) => [m.team, m.to, m.from].includes(team.espnId))
                    .map((m, j) => (
                      <T key={`${m.player}${m.action}`} style={{ fontSize: 15, lineHeight: 21 }}>
                        {j ? ' · ' : ''}
                        {m.action === 'add' ? 'Added' : m.action === 'drop' ? 'Dropped' : m.to === team.espnId ? 'Got' : 'Sent'}{' '}
                        <PlayerName id={m.player} bold={false}>{m.name}</PlayerName>
                      </T>
                    ))}
                </T>
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <Card style={{ gap: 0, paddingVertical: 0 }}>
        <LinkRow i={0} label="Draft recap" onPress={() => router.push('/draft')} />
        <LinkRow i={1} label="Power rankings" onPress={() => router.push('/rankings')} />
        <LinkRow i={2} label="Analytics" onPress={() => router.push('/analytics')} />
      </Card>
    </>
  );
}
