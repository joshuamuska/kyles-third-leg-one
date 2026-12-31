import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { PlayerName, PlayerPress } from '@/components/player-link';
import { Avatar, Card, Empty, Kicker, Loading, More, Page, Tag, PlayerImage, Segments, T } from '@/components/ui';
import { f1, managerName, rec, slotName, slotRank, standingsSort } from '@/lib/format';
import { useLeague, viewed } from '@/lib/league';
import { useMe } from '@/lib/me';
import { Space, useColors, useStripes } from '@/lib/theme';
import type { RosterPlayer, Transaction } from '@/lib/types';

const STARTING = new Set(['QB', 'RB', 'WR', 'TE', 'RB/WR/TE', 'FLEX', 'WR/TE', 'OP', 'D/ST', 'K']);
const INJURY: Record<string, string> = {
  QUESTIONABLE: 'Questionable',
  DOUBTFUL: 'Doubtful',
  OUT: 'Out',
  INJURY_RESERVE: 'IR',
  SUSPENSION: 'Suspended',
};

function PlayerRow({ p, i }: { p: RosterPlayer; i: number }) {
  const c = useColors();
  const stripe = useStripes();
 const tag = p.injury ? INJURY[p.injury] : undefined;
  const slot = STARTING.has(p.slot) ? slotName(p.slot) : p.pos;
  return (
    <PlayerPress
      id={p.id}
      name={p.name}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: Space.md,
        paddingVertical: 9,
        ...stripe(i),
      }}>
      <T kind="small" muted style={{ width: 40, fontWeight: '700' }}>
        {slot}
      </T>
      <PlayerImage p={p} size={34} />
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: '600' }} numberOfLines={1}>
          {p.name}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T kind="small" muted>
            {slot === 'FLEX' ? `${p.pos} · ` : ''}
            {p.nfl}
          </T>
          {tag ? <Tag label={tag} color={tag === 'Questionable' ? c.champ : c.live} /> : null}
        </View>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <T kind="num" style={{ fontSize: 15 }}>
          {p.avg != null ? f1(p.avg) : '–'}
        </T>
        <T muted style={{ fontSize: 11 }}>
          {f1(p.pts)} total
        </T>
      </View>
    </PlayerPress>
  );
}

function Group({ title, players }: { title: string; players: RosterPlayer[] }) {
  if (!players.length) return null;
  return (
    <View style={{ gap: Space.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Kicker label={title} />
        <T kind="small" muted>
          Per game
        </T>
      </View>
      <Card style={{ gap: 0, paddingVertical: 0 }}>
        {players.map((p, i) => (
          <PlayerRow key={p.id} p={p} i={i} />
        ))}
      </Card>
    </View>
  );
}

function MoveRow({ x, i }: { x: Transaction; i: number }) {
  const { season, managers } = useLeague();
  const c = useColors();
  const stripe = useStripes();
 const team = (id: number | undefined) => season?.teams.find((t) => t.espnId === id);
  const kind = x.types.includes('trade') ? 'Trade' : x.types.includes('waiver') ? 'Waivers' : 'Free agent';
  // Trades list where each player went; adds and drops list the team that made the move.
  const teams = [...new Set(x.moves.map((m) => m.team ?? m.to))];
  return (
    <View style={{ paddingVertical: 10, ...stripe(i), gap: 6 }}>
      <T kind="small" muted>
        {new Date(x.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {kind}
      </T>
      {teams.map((tid) => {
        const t = team(tid);
        return (
          <View key={tid} style={{ flexDirection: 'row', gap: Space.sm, alignItems: 'flex-start' }}>
            <Avatar id={t?.manager ?? null} size={24} />
            <View style={{ flex: 1 }}>
              {x.moves
                .filter((m) => (m.team ?? m.to) === tid)
                .map((m) => (
                  <T key={`${m.player}${m.action}`} style={{ fontSize: 15, lineHeight: 21 }}>
                    <T style={{ fontSize: 15, fontWeight: '700' }} color={m.action === 'drop' ? c.down : m.action === 'add' ? c.up : c.text}>
                      {m.action === 'add' ? 'Added' : m.action === 'drop' ? 'Dropped' : 'Got'}
                    </T>{' '}
                    <PlayerName id={m.player} bold={false}>{m.name}</PlayerName>{' '}
                    <T kind="small" muted>
                      {m.pos} · {m.nfl}
                    </T>
                  </T>
                ))}
              <T kind="small" muted>
                {managerName(managers, t?.manager ?? null, t?.name ?? '')}
              </T>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// Every roster (starters, bench, IR, with points per game) and the league's moves.
function Rosters() {
  const { season, managers } = useLeague();
  const me = useMe();
  const c = useColors();
  const params = useLocalSearchParams<{ team?: string }>();
  const [view, setView] = useState<'rosters' | 'moves'>('rosters');
  const [picked, setPicked] = useState<number | null>(null);
  const [shown, setShown] = useState(60);

  if (!season) {
    return (
      <Page>
        <Loading />
      </Page>
    );
  }
  const teams = [...season.teams].sort(standingsSort);
  const fallback = teams.find((t) => t.manager === (params.team ?? me.id)) ?? teams[0];
  const team = teams.find((t) => t.espnId === picked) ?? fallback;
  const roster = season.rosters?.find((r) => r.espnId === team.espnId)?.players ?? [];
  const starters = roster.filter((p) => STARTING.has(p.slot)).sort((a, b) => slotRank(a.slot) - slotRank(b.slot));
  const bench = roster.filter((p) => p.slot === 'BE').sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
  const ir = roster.filter((p) => p.slot === 'IR');
  const moves = [...(season.transactions ?? [])].sort((a, b) => b.date - a.date);

  return (
    <Page footnote={false}>
      <Segments
        options={[
          { key: 'rosters', label: 'Rosters' },
          { key: 'moves', label: 'Moves' },
        ]}
        value={view}
        onChange={setView}
      />

      {view === 'rosters' ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.lg }} contentContainerStyle={{ paddingHorizontal: Space.lg, gap: Space.md }}>
            {teams.map((t) => {
              const on = t.espnId === team.espnId;
              return (
                <Pressable key={t.espnId} onPress={() => setPicked(t.espnId)} style={{ alignItems: 'center', gap: 4, opacity: on ? 1 : 0.55 }}>
                  <Avatar id={t.manager} size={44} />
                  <T kind="small" style={{ fontWeight: on ? '800' : '500' }}>
                    {managerName(managers, t.manager, t.name)}
                  </T>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            onPress={() => team.manager && router.push({ pathname: '/manager/[id]', params: { id: team.manager } })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
            <View style={{ flex: 1 }}>
              <T kind="title" style={{ fontSize: 29 }}>
                {team.name.trim()}
              </T>
              <T muted>
                {managerName(managers, team.manager, team.owner)} · {rec(team)}
              </T>
            </View>
            <T muted>›</T>
          </Pressable>

          {roster.length ? (
            <>
              <Group title="Starters" players={starters} />
              <Group title="Bench" players={bench} />
              <Group title="Injured reserve" players={ir} />
            </>
          ) : (
            <Empty title="No roster yet" />
          )}
        </>
      ) : moves.length ? (
        <Card style={{ gap: 0, paddingVertical: 0 }}>
          {moves.slice(0, shown).map((x, i) => (
            <MoveRow key={x.id} x={x} i={i} />
          ))}
          {moves.length > shown ? (
            <View style={{ paddingVertical: Space.md }}>
              <More label={`All ${moves.length} moves`} color={c.muted} onPress={() => setShown(moves.length)} />
            </View>
          ) : null}
        </Card>
      ) : (
        <Empty title="No moves yet" />
      )}
    </Page>
  );
}

export default viewed(Rosters);
