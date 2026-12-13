import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { GameCard, Table } from '@/components/cards';
import { SiteHeader } from '@/components/site-header';
import { Avatar, Card, Chips, Divider, Empty, Heading, Kicker, LinkRow, Loading, Page, Stat, T } from '@/components/ui';
import { f2, managerName, ord, rec, standingsSort } from '@/lib/format';
import { meetings, nextWeek } from '@/lib/next';
import { playoffOdds } from '@/lib/odds';
import type { Season, Team } from '@/lib/types';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { lastFinal } from '@/lib/stats';
import { Space, useColors } from '@/lib/theme';

// Next week, up top: your opponent (with how they're doing and any game you've already played
// them), then the rest of the week's pairings.
function NextWeekCard({ season }: { season: Season }) {
  const { managers } = useLeague();
  const me = useMe();
  const c = useColors();
  const nw = nextWeek(season);
  if (!nw) return null;
  const mineId = season.teams.find((t) => t.manager === me.id)?.espnId;
  const mine = nw.games.find((g) => g.a.espnId === mineId || g.b?.espnId === mineId);
  const opp = mine ? (mine.a.espnId === mineId ? mine.b : mine.a) : null;
  const name = (t: Team) => managerName(managers, t.manager, t.owner);
  const pfRank = (t: Team) => 1 + season.teams.filter((o) => o.pf > t.pf).length;
  const past = opp && mineId ? meetings(season, mineId, opp.espnId) : [];
  const title = nw.playoff ? (nw.week === season.regularSeasonWeeks + 1 ? 'Playoffs, round 1' : 'Playoffs') : 'Next week';
  const rest = nw.games.filter((g) => g !== mine);

  return (
    <View style={{ gap: Space.md }}>
      <Heading kicker={`Week ${nw.week}${nw.projected ? ' · projected' : ''}`} title={title} />
      {me.id && mineId && nw.games.length ? (
        <Card featured style={{ gap: Space.md }}>
          {mine && opp ? (
            <>
              <Kicker label="You play" />
              <Pressable
                onPress={() => opp.manager && router.push({ pathname: '/manager/[id]', params: { id: opp.manager } })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
                <Avatar id={opp.manager} size={56} />
                <View style={{ flex: 1 }}>
                  <T kind="display" color="#fff" style={{ fontSize: 30, lineHeight: 30 }}>
                    {name(opp)}
                  </T>
                  <T color="rgba(243,245,239,0.75)">{opp.name.trim()}</T>
                </View>
                <T color="rgba(243,245,239,0.75)">›</T>
              </Pressable>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Stat value={rec(opp)} label="Record" align="center" onTurf />
                <Stat value={opp.seed ? ord(opp.seed) : '–'} label="Seed" align="center" onTurf />
                <Stat value={f2(opp.pf)} label={`Points (${ord(pfRank(opp))})`} align="center" onTurf />
              </View>
              {past.length ? (
                <T color="rgba(243,245,239,0.85)" style={{ fontSize: 14.5 }}>
                  This season:{' '}
                  {past
                    .map(({ week, m }) => {
                      const us = m.home.espnId === mineId ? m.home : m.away!;
                      const them = m.home.espnId === mineId ? m.away! : m.home;
                      return `${us.score > them.score ? 'won' : us.score < them.score ? 'lost' : 'tied'} ${f2(us.score)}–${f2(them.score)} in week ${week}`;
                    })
                    .join('; ')}
                  .
                </T>
              ) : (
                <T color="rgba(243,245,239,0.85)" style={{ fontSize: 14.5 }}>
                  You haven’t played {name(opp)} this season.
                </T>
              )}
            </>
          ) : mine ? (
            <T color="#fff" style={{ fontSize: 17, fontWeight: '700' }}>
              You’d have a first-round bye.
            </T>
          ) : (
            <T color="#fff" style={{ fontSize: 16 }}>
              {nw.projected ? 'You’re outside the playoff spots right now.' : 'You don’t have a game scheduled yet.'}
            </T>
          )}
        </Card>
      ) : null}
      {rest.length ? (
        <Card style={{ gap: 0, paddingVertical: Space.xs }}>
          {rest.map((g, i) => (
            <View
              key={g.a.espnId}
              style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingVertical: 10, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: c.line }}>
              <Avatar id={g.a.manager} size={28} />
              <T style={{ fontWeight: '600', flex: 1 }} numberOfLines={1}>
                {name(g.a)}
                <T muted> {g.b ? 'vs' : '· bye'} </T>
                {g.b ? name(g.b) : ''}
              </T>
              {g.b ? <Avatar id={g.b.manager} size={28} /> : null}
              {g.label ? (
                <T kind="small" muted style={{ width: 70, textAlign: 'right' }}>
                  {g.label}
                </T>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}
      {nw.note ? (
        <T kind="small" muted>
          {nw.note}
        </T>
      ) : null}
    </View>
  );
}

// Playoff, bye and title chances from simulating the rest of the season and the bracket.
function OddsCard({ season }: { season: Season }) {
  const { managers } = useLeague();
  const me = useMe();
  const c = useColors();
  const odds = useMemo(() => playoffOdds(season), [season]);
  if (!odds) return null;
  const pct = (x: number) => (x >= 0.9995 ? '✓' : x <= 0.0005 ? '–' : x < 0.01 ? '<1%' : x > 0.99 ? '>99%' : `${Math.round(x * 100)}%`);
  const head = (label: string) => (
    <T kind="small" muted style={{ width: 62, textAlign: 'right', fontWeight: '700' }}>
      {label}
    </T>
  );
  return (
    <View style={{ gap: Space.md }}>
      <Heading
        title="Playoff odds"
        lede={
          season.espnOdds && Object.keys(season.espnOdds).length
            ? 'Playoff chances are ESPN’s own. Bye and title chances come from simulating the rest of the season and the bracket 4,000 times, tuned to be as cautious as ESPN.'
            : 'Chances from simulating the rest of the season and the bracket 4,000 times, tuned to be as cautious as ESPN’s.'
        }
      />
      <Card style={{ gap: 0, paddingVertical: Space.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
          <View style={{ flex: 1 }} />
          {head('Playoffs')}
          {head('Bye')}
          {head('Title')}
        </View>
        {odds.map((o) => {
          const mine = o.team.manager === me.id;
          return (
            <View
              key={o.team.espnId}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingVertical: 9,
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: c.line,
                backgroundColor: mine ? c.accentSoft : 'transparent',
                marginHorizontal: -Space.lg,
                paddingHorizontal: Space.lg,
              }}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: Space.sm }}>
                <Avatar id={o.team.manager} size={28} />
                <View>
                  <T style={{ fontWeight: '600' }}>{managerName(managers, o.team.manager, o.team.owner)}</T>
                  <T kind="small" muted>
                    {rec(o.team)}
                    {o.clinch === 'TOP_SEED_BYE' ? ' · clinched a bye' : o.clinch === 'ELIMINATED' ? ' · eliminated' : o.clinch && o.clinch !== 'UNKNOWN' ? ' · clinched' : ''}
                  </T>
                </View>
              </View>
              {[o.playoffs, o.bye, o.title].map((x, k) => (
                <T key={k} kind="num" style={{ width: 62, textAlign: 'right', fontSize: 15 }} color={k === 2 && x >= 0.2 ? c.accentText : undefined}>
                  {pct(x)}
                </T>
              ))}
            </View>
          );
        })}
      </Card>
    </View>
  );
}

type SortKey = 'seed' | 'name' | 'team' | 'rec' | 'pf' | 'pa';
const COLS: { k: SortKey; label: string; asc?: boolean }[] = [
  { k: 'seed', label: 'Seed', asc: true },
  { k: 'name', label: 'Manager', asc: true },
  { k: 'team', label: 'Team', asc: true },
  { k: 'rec', label: 'Record' },
  { k: 'pf', label: 'PF' },
  { k: 'pa', label: 'PA' },
];

// "This season": next week, standings, then every game of the chosen week with its recap and lineups.
export default function Live() {
  const { season, managers } = useLeague();
  const me = useMe();
  const params = useLocalSearchParams<{ week?: string }>();
  const [picked, setPicked] = useState<number | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('seed');
  const [dir, setDir] = useState(1);

  if (!season) {
    return (
      <Page header={<SiteHeader active="live" title="Season" />}>
        <Loading />
      </Page>
    );
  }

  const done = lastFinal(season);
  const week = picked ?? (params.week ? Number(params.week) : (done?.week ?? season.currentWeek));
  const w = season.weeks.find((x) => x.week === week);
  const name = (t: Team) => managerName(managers, t.manager, t.owner);
  const pct = (t: Team) => (t.w + t.t / 2) / Math.max(1, t.w + t.l + t.t);
  const val = (t: Team): number | string =>
    sortKey === 'name' ? name(t) : sortKey === 'team' ? t.name.trim().toLowerCase() : sortKey === 'rec' ? pct(t) : sortKey === 'pf' ? t.pf : sortKey === 'pa' ? t.pa : 0;
  const seeded = [...season.teams].sort(standingsSort);
  const teams =
    sortKey === 'seed'
      ? dir > 0
        ? seeded
        : [...seeded].reverse()
      : [...seeded].sort((a, b) => {
          const x = val(a);
          const y = val(b);
          return (x > y ? 1 : x < y ? -1 : 0) * dir || b.pf - a.pf;
        });
  const seedOf = (t: Team) => t.seed || seeded.indexOf(t) + 1;
  const updated = new Date(season.updated.replace(/\+00:00$/, 'Z'));

  return (
    <Page header={<SiteHeader active="live" title="Season" />} footnote>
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

      <NextWeekCard season={season} />

      <Card style={{ gap: 0, paddingVertical: Space.xs }}>
        <LinkRow label="Pick’em" sub="Pick every game before kickoff; season leaderboard" onPress={() => router.push('/pickem')} />
        <Divider />
        <LinkRow label="Weekly roundups" sub="The recap of every week, with the lineup calls that decided games" onPress={() => router.push('/articles')} />
        <Divider />
        <LinkRow label="Power rankings" sub="Where every team stands, updated each week" onPress={() => router.push('/rankings')} />
        <Divider />
        <LinkRow label="Rosters and moves" sub="Every roster, plus adds, drops and trades" onPress={() => router.push('/rosters')} />
      </Card>

      <View style={{ gap: Space.sm }}>
        <Heading title="Standings" />
        <T kind="small" muted>
          Tap a column to sort by it; tap again to flip.
        </T>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.xl }} contentContainerStyle={{ paddingHorizontal: Space.xl }}>
        <View style={{ width: 590 }}>
          <Table
            head={COLS.map((x) => x.label + (x.k === sortKey ? (dir > 0 ? ' ↑' : ' ↓') : ''))}
            onPressHead={(j) => {
              const k = COLS[j].k;
              if (k === sortKey) setDir(-dir);
              else {
                setSortKey(k);
                setDir(COLS[j].asc ? 1 : -1);
              }
            }}
            widths={[52, 90, 'flex', 70, 74, 74]}
            align={['right', 'left', 'left', 'right', 'right', 'right']}
            rows={teams.map((t) => [
              seedOf(t),
              name(t),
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

      <OddsCard season={season} />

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
