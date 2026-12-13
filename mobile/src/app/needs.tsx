import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Avatar, Card, Divider, Empty, Heading, Kicker, Loading, More, Note, Page, Pill, PlayerImage, T } from '@/components/ui';
import { espnLinks, openEspn } from '@/lib/espn';
import { f1, managerName, ord } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { analyzeLeague, AVAIL_LABEL, teamNeeds, thisWeekHoles, type Hole, type Need, type Rated, type TeamAnalysis, type Upgrade } from '@/lib/needs';
import { Space, useColors } from '@/lib/theme';

const ppg = (n: number) => `${f1(n)}`;
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${f1(Math.abs(n))}`;

// Small tags after a player's name: injury, suspension, bye.
function Flags({ p }: { p: Rated }) {
  const c = useColors();
  const tags: [string, string][] = [];
  if (p.avail !== 'ok') tags.push([AVAIL_LABEL[p.avail].toUpperCase(), p.avail === 'questionable' ? c.champ : c.accent]);
  if (p.byeThisWeek) tags.push(['BYE THIS WEEK', c.muted]);
  if (!tags.length) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap', marginTop: 2 }}>
      {tags.map(([t, col]) => (
        <Pill key={t} label={t} color={col} style={{ fontSize: 9.5 }} />
      ))}
    </View>
  );
}

function PlayerLine({ p, right, sub }: { p: Rated; right?: ReactNode; sub?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: 8 }}>
      <PlayerImage p={p} size={34} />
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: '700' }} numberOfLines={1}>
          {p.name}
        </T>
        <T kind="small" muted numberOfLines={1}>
          {p.pos} · {p.nfl}
          {sub ? ` · ${sub}` : ''}
        </T>
        <Flags p={p} />
      </View>
      {right}
    </View>
  );
}

// "8th of 10" chips for each position group, colored by how the group ranks.
function GroupStrip({ t, teams }: { t: TeamAnalysis; teams: number }) {
  const c = useColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.xl }} contentContainerStyle={{ paddingHorizontal: Space.xl, gap: 8 }}>
      {t.groups.map((g) => {
        const good = g.rank <= Math.ceil(teams / 3);
        const bad = g.rank > teams - Math.ceil(teams / 3);
        const col = good ? c.up : bad ? c.down : c.muted;
        return (
          <View
            key={g.group}
            style={{ borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, alignItems: 'center', minWidth: 70 }}>
            <T kind="small" muted style={{ fontWeight: '700' }}>
              {g.group}
            </T>
            <T kind="display" color={col} style={{ fontSize: 24, lineHeight: 26 }}>
              {ord(g.rank)}
            </T>
            <T muted style={{ fontSize: 11 }}>
              {signed(g.gap)}/gm
            </T>
          </View>
        );
      })}
    </ScrollView>
  );
}

function Lineup({ t }: { t: TeamAnalysis }) {
  const c = useColors();
  return (
    <Card style={{ gap: 0, paddingVertical: Space.xs }}>
      {t.spots.map((s, i) => (
        <View key={s.slot} style={{ borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: c.line, flexDirection: 'row', alignItems: 'center', gap: Space.sm }}>
          <T kind="small" muted style={{ width: 44, fontWeight: '700' }}>
            {s.slot}
          </T>
          <View style={{ flex: 1 }}>
            {s.player ? (
              <PlayerLine
                p={s.player}
                right={
                  <View style={{ alignItems: 'flex-end' }}>
                    <T kind="num" style={{ fontSize: 16 }}>
                      {ppg(s.player.q)}
                    </T>
                    <T style={{ fontSize: 11.5, fontWeight: '700' }} color={s.gap >= 0 ? c.up : c.down}>
                      {signed(s.gap)} vs avg
                    </T>
                  </View>
                }
              />
            ) : (
              <T muted style={{ paddingVertical: 14 }}>
                Nobody healthy to start here
              </T>
            )}
          </View>
        </View>
      ))}
    </Card>
  );
}

function UpgradeRow({ u, mine }: { u: Upgrade; mine?: string | null }) {
  const { managers } = useLeague();
  const c = useColors();
  const sub =
    u.from === 'waivers'
      ? `${u.player.owned != null && u.player.owned >= 0 ? `${Math.round(u.player.owned)}% owned` : 'Free agent'}`
      : `${u.owner?.manager ? managers[u.owner.manager]?.name : u.owner?.owner}'s team`;
  return (
    <View>
      <PlayerLine
        p={u.player}
        sub={sub}
        right={
          <View style={{ alignItems: 'flex-end' }}>
            <T kind="num" color={c.up} style={{ fontSize: 16 }}>
              {signed(u.gain)}
            </T>
            <T muted style={{ fontSize: 11 }}>
              pts/gm
            </T>
          </View>
        }
      />
      {u.from === 'trade' && u.offer ? (
        <T kind="small" muted style={{ marginLeft: 46, marginTop: -2, marginBottom: 6 }}>
          Offer {u.offer.player.name} ({u.offer.player.pos}). Their lineup goes up {f1(u.offer.theirGain)} too
          {u.owner?.manager ? `, so it's worth pitching to ${managerName(managers, u.owner.manager)}` : ''}.{' '}
          <T
            kind="small"
            color={c.accentText}
            style={{ fontWeight: '700' }}
            onPress={() =>
              router.push({
                pathname: '/trade',
                params: { a: mine ?? '', b: u.owner?.manager ?? '', give: String(u.offer!.player.id), get: String(u.player.id) },
              })
            }>
            Check this trade →
          </T>
        </T>
      ) : null}
    </View>
  );
}

function NeedCard({ n, hasFreeAgents, mine }: { n: Need; hasFreeAgents: boolean; mine?: string | null }) {
  const c = useColors();
  const p = n.spot.player;
  return (
    <Card style={{ padding: Space.lg, gap: Space.md }}>
      <View style={{ gap: 4 }}>
        <Kicker label={`${n.spot.slot}${n.thin ? ' · no healthy backup' : ''}`} />
        <T kind="display" style={{ fontSize: 24, lineHeight: 26 }}>
          {p ? `${p.name}: ${ppg(p.q)} a game` : 'Empty spot'}
        </T>
        <T kind="small" muted>
          {f1(Math.abs(n.spot.gap))} below the league’s average {n.spot.slot} ({ppg(n.spot.leagueAvg)}).
        </T>
      </View>

      <Divider />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T kind="kicker" muted style={{ fontSize: 11 }}>
          On waivers
        </T>
        <Pressable onPress={() => openEspn(espnLinks.addPlayers())} hitSlop={8}>
          <T kind="small" color={c.accentText} style={{ fontWeight: '700' }}>
            Add in ESPN ↗
          </T>
        </Pressable>
      </View>
      {n.waivers.length ? (
        n.waivers.map((u) => <UpgradeRow key={u.player.id} u={u} />)
      ) : (
        <T kind="small" muted>
          {hasFreeAgents ? 'Nobody available who’d improve your lineup.' : 'Free agents show up after the next ESPN update.'}
        </T>
      )}

      <Divider />
      <T kind="kicker" muted style={{ fontSize: 11 }}>
        Trade ideas
      </T>
      {n.trades.length ? (
        n.trades.map((u) => <UpgradeRow key={`${u.player.id}-${u.offer?.player.id}`} u={u} mine={mine} />)
      ) : (
        <T kind="small" muted>
          No trade that makes both lineups better.
        </T>
      )}
    </Card>
  );
}

function HoleCard({ h, hasFreeAgents }: { h: Hole; hasFreeAgents: boolean }) {
  return (
    <Card style={{ gap: Space.sm }}>
      <Kicker label={`${h.slot} · ${h.reason}`} />
      <PlayerLine p={h.starter} sub={`${ppg(h.starter.q)} a game when he plays`} />
      {h.pickups.length ? (
        <>
          <T kind="kicker" muted style={{ fontSize: 11 }}>
            This week only, on waivers
          </T>
          {h.pickups.map((u) => (
            <UpgradeRow key={u.player.id} u={u} />
          ))}
        </>
      ) : (
        <T kind="small" muted>
          {hasFreeAgents ? 'Your bench covers this one; no free agent would do better.' : 'Free agents show up after the next ESPN update.'}
        </T>
      )}
    </Card>
  );
}

export default function Needs() {
  const { season, managers } = useLeague();
  const me = useMe();
  const params = useLocalSearchParams<{ team?: string }>();
  const league = useMemo(() => analyzeLeague(season), [season]);
  const defaultId = params.team ?? me.id ?? season?.teams[0]?.manager ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const id = picked ?? defaultId;
  const t = league.teams.find((x) => x.team.manager === id) ?? league.teams[0];
  const needs = useMemo(() => (t ? teamNeeds(league, t.team.espnId) : []), [league, t]);
  const week = useMemo(() => (t ? thisWeekHoles(league, t.team.espnId) : { holes: [], drop: 0 }), [league, t]);

  if (!season) {
    return (
      <Page>
        <Loading />
      </Page>
    );
  }
  if (!t || !league.ready) {
    return (
      <Page>
        <Empty title="Not enough data yet" body="Rosters and weekly scores load with the ESPN update." />
      </Page>
    );
  }

  const name = managerName(managers, t.team.manager, t.team.owner);
  const longTerm = t.longTerm;
  const questionable = t.spots.filter((s) => s.player?.avail === 'questionable');

  return (
    <Page footnote={false}>
      <Stack.Screen options={{ title: 'Team needs' }} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.xl }} contentContainerStyle={{ paddingHorizontal: Space.xl, gap: 10 }}>
        {league.teams.map((x) => {
          const on = x === t;
          return (
            <Pressable key={x.team.espnId} onPress={() => setPicked(x.team.manager)} style={{ alignItems: 'center', gap: 4, opacity: on ? 1 : 0.55 }}>
              <Avatar id={x.team.manager} size={44} />
              <T kind="small" style={{ fontWeight: on ? '700' : '500' }}>
                {managerName(managers, x.team.manager, x.team.owner)}
              </T>
            </Pressable>
          );
        })}
      </ScrollView>

      <Heading
        big
        kicker="Upgrade finder"
        title={`${name}’s team`}
        lede={`At full strength: ${f1(t.total)} expected points a game, ${ord(t.totalRank)} of ${league.teams.length}.${
          week.holes.length ? ` This week: ${f1(t.nowTotal)}, with ${week.holes.length} starter${week.holes.length === 1 ? '' : 's'} hurt or on bye.` : ''
        }`}
        action={<More label="Trade calculator" onPress={() => router.push({ pathname: '/trade', params: { a: t.team.manager ?? '' } })} />}
      />

      <View style={{ gap: Space.md }}>
        <Heading
          title="By position"
          lede="Each group at full strength against the league average for the same spots. Short injuries and byes don't count against it; IR and suspensions do."
        />
        <GroupStrip t={t} teams={league.teams.length} />
      </View>

      <View style={{ gap: Space.md }}>
        <Heading
          title="Biggest needs"
          lede={`The full-strength spots furthest below the league average, and who could fix them for the rest of the season. Rosters and the waiver wire are from ESPN as of ${new Date(
            season.updated.replace(/\+00:00$/, 'Z'),
          ).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })} and refresh every hour.`}
        />
        {needs.length ? (
          needs.map((n) => <NeedCard key={n.spot.slot} n={n} hasFreeAgents={league.hasFreeAgents} mine={t.team.manager} />)
        ) : (
          <Card>
            <T>No lineup spot is meaningfully below the league average. Nice roster.</T>
          </Card>
        )}
      </View>

      {week.holes.length ? (
        <View style={{ gap: Space.md }}>
          <Heading
            title="This week"
            lede={`Starters who can't play this week cost about ${f1(week.drop)} expected points. Short-term fills, if you want one:`}
          />
          {week.holes.map((h) => (
            <HoleCard key={h.slot} h={h} hasFreeAgents={league.hasFreeAgents} />
          ))}
        </View>
      ) : null}

      {longTerm.length || questionable.length ? (
        <View style={{ gap: Space.md }}>
          <Heading title="Injuries and availability" />
          <Card style={{ gap: 0, paddingVertical: Space.xs }}>
            {questionable.map((s) => (
              <PlayerLine key={`q${s.player!.id}`} p={s.player!} sub={`Starts at ${s.slot} if he plays`} />
            ))}
            {longTerm.map((p) => (
              <PlayerLine key={`l${p.id}`} p={p} sub="Not counted until he's back" />
            ))}
          </Card>
        </View>
      ) : null}

      <View style={{ gap: Space.md }}>
        <Heading
          title="Full-strength lineup"
          lede="Who'd start with everyone back except IR and suspensions: expected points per game, and each spot against the league's average for it."
        />
        <Lineup t={t} />
      </View>

      <Note>
        Expected points per game blend the season average (40%), ESPN’s rest-of-season projection (35%) and the last three games
        (25%). Lineups ignore where players sit on ESPN: WR1 is the best receiver, FLEX the best RB, WR or TE left. Needs and the
        league averages use full-strength lineups, where only IR and suspensions are missing; this week’s injuries and byes are
        shown separately. Upgrades count how much the whole lineup improves, and trade ideas only list swaps that make both teams’
        lineups better.
      </Note>
    </Page>
  );
}
