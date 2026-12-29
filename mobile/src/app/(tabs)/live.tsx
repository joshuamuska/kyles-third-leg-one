import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { BracketRounds } from '@/components/bracket';
import { GameCard } from '@/components/cards';
import { roundName } from '@/components/game-hero';
import { SiteHeader } from '@/components/site-header';
import { Trophy } from '@/components/trophy';
import { Avatar, Card, Chips, Empty, Heading, HowItWorks, Kicker, LinkRow, Loading, More, Page, Segments, Stat, T } from '@/components/ui';
import { buildBracket } from '@/lib/bracket';
import { SITE_URL } from '@/lib/config';
import { f2, managerColor, managerName, ord, rec, standingsSort } from '@/lib/format';
import { meetings, nextWeek } from '@/lib/next';
import { playoffOdds } from '@/lib/odds';
import type { Season, Team } from '@/lib/types';
import { useLeague, viewed } from '@/lib/league';
import { useMe } from '@/lib/me';
import { lastFinal } from '@/lib/stats';
import { Space, useColors, useStripes } from '@/lib/theme';

// Next week, up top: your opponent (with how they're doing and any game you've already played
// them), then the rest of the week's pairings.
function NextWeekCard({ season }: { season: Season }) {
  const { managers } = useLeague();
  const me = useMe();
  const c = useColors();
  const stripe = useStripes();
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
              <Kicker label="You play" color={c.onTurfMuted} />
              <Pressable
                onPress={() => opp.manager && router.push({ pathname: '/manager/[id]', params: { id: opp.manager } })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
                <Avatar id={opp.manager} size={56} />
                <View style={{ flex: 1 }}>
                  <T kind="name" color="#fff">
                    {name(opp)}
                  </T>
                  <T color={c.onTurfMuted}>{opp.name.trim()}</T>
                </View>
                <T color={c.onTurfMuted}>›</T>
              </Pressable>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Stat value={rec(opp)} label="Record" align="center" onTurf />
                <Stat value={opp.seed ? ord(opp.seed) : '–'} label="Seed" align="center" onTurf />
                <Stat value={f2(opp.pf)} label={`Points (${ord(pfRank(opp))})`} align="center" onTurf />
              </View>
              {past.length ? (
                <T color={c.onTurfMuted} style={{ fontSize: 14.5 }}>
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
                <T color={c.onTurfMuted} style={{ fontSize: 14.5 }}>
                  First meeting this season.
                </T>
              )}
            </>
          ) : mine ? (
            <T color="#fff" style={{ fontSize: 17, fontWeight: '700' }}>
              First-round bye
            </T>
          ) : (
            <T color="#fff" style={{ fontSize: 16 }}>
              {nw.projected ? 'Outside the playoffs' : 'No game scheduled'}
            </T>
          )}
        </Card>
      ) : null}
      {rest.length ? (
        <Card style={{ gap: 0, paddingVertical: 0 }}>
          {rest.map((g, i) => (
            <View
              key={g.a.espnId}
              style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingVertical: 10, ...stripe(i) }}>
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
  const all = useMemo(() => playoffOdds(season), [season]);
  const [open, setOpen] = useState(false);
  if (!all) return null;
  // In the playoffs only the teams still alive matter. The full table is a tap away.
  const short = season.currentWeek > season.regularSeasonWeeks && !open;
  const odds = short ? all.filter((o) => o.title > 0.0005).sort((a, b) => b.title - a.title) : all;
  const pct = (x: number) => (x >= 0.9995 ? '✓' : x <= 0.0005 ? '–' : x < 0.01 ? '<1%' : x > 0.99 ? '>99%' : `${Math.round(x * 100)}%`);
  const head = (label: string) => (
    <T kind="small" color={c.onHead} style={{ width: 62, textAlign: 'right', fontWeight: '700' }}>
      {label}
    </T>
  );
  return (
    <View style={{ gap: Space.md }}>
      <Heading
        title={short ? 'Title odds' : 'Playoff odds'}
        action={season.currentWeek > season.regularSeasonWeeks ? <More label={open ? 'Less' : 'All odds'} color={c.muted} onPress={() => setOpen(!open)} /> : null}
      />
      <Card style={{ gap: 0, paddingVertical: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 9, marginHorizontal: -Space.lg, paddingHorizontal: Space.lg, backgroundColor: c.head }}>
          <View style={{ flex: 1 }} />
          {short ? null : head('Playoffs')}
          {short ? null : head('Bye')}
          {head('Title')}
        </View>
        {odds.map((o, i) => {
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
                backgroundColor: mine ? managerColor(managers, me.id, c) + '1F' : i % 2 ? c.alt : c.surface,
                marginHorizontal: -Space.lg,
                paddingHorizontal: Space.lg,
              }}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: Space.sm }}>
                <Avatar id={o.team.manager} size={28} />
                <View>
                  <T style={{ fontWeight: '600' }}>{managerName(managers, o.team.manager, o.team.owner)}</T>
                  <T kind="small" muted>
                    {rec(o.team)}
                    {short ? '' : knockedOut(season, o.team.espnId) ? ' · knocked out' : o.clinch === 'TOP_SEED_BYE' ? ' · clinched a bye' : o.clinch === 'ELIMINATED' ? ' · eliminated' : o.clinch && o.clinch !== 'UNKNOWN' ? ' · clinched' : ''}
                  </T>
                </View>
              </View>
              {(short ? [o.title] : [o.playoffs, o.bye, o.title]).map((x, k, xs) => (
                <T key={k} kind="num" style={{ width: 62, textAlign: 'right', fontSize: short ? 17 : 15 }} color={k === xs.length - 1 && (short || x >= 0.2) ? c.champ : undefined}>
                  {pct(x)}
                </T>
              ))}
            </View>
          );
        })}
      </Card>
      <HowItWorks>
        {season.espnOdds && Object.keys(season.espnOdds).length ? 'Playoffs: ESPN. ' : ''}
        Bye and title: 4,000 simulations of the rest of the season.
      </HowItWorks>
    </View>
  );
}

// Lost a finished game in the title bracket.
const knockedOut = (s: Season, id: number) =>
  s.weeks.some((w) => w.week > s.regularSeasonWeeks && w.matchups.some((m) => m.final && m.away && m.type === 'WINNERS_BRACKET' && (m.home.score < m.away.score ? m.home : m.away).espnId === id));

type SortKey = 'final' | 'rec' | 'pf' | 'pa';

// Seeds, records and points, with the playoff line. Sorts by record (seed), points for or against.
function Standings({ season }: { season: Season }) {
  const { managers } = useLeague();
  const me = useMe();
  const c = useColors();
  const [sort, setSort] = useState<SortKey>(season.seasonOver ? 'final' : 'rec');
  const seeded = [...season.teams].sort(standingsSort);
  const teams = sort === 'rec' ? seeded : [...seeded].sort((a, b) => (sort === 'final' ? a.final - b.final : b[sort] - a[sort]));
  const seedOf = (t: Team) => t.seed || seeded.indexOf(t) + 1;
  const cut = season.playoffTeams || 6;
  // Nobody has earned a bye until a week is final.
  const byes = season.teams.some((t) => t.w + t.l + t.t) ? 2 ** Math.ceil(Math.log2(cut)) - cut : 0;
  const num = { textAlign: 'right', fontVariant: ['tabular-nums'] } as const;
  return (
    <View style={{ gap: Space.md }}>
      <Segments<SortKey>
        options={[
          ...(season.seasonOver ? [{ key: 'final' as const, label: 'Final' }] : []),
          { key: 'rec', label: season.seasonOver ? 'Seed' : 'Record' },
          { key: 'pf', label: season.seasonOver ? 'For' : 'Points for' },
          { key: 'pa', label: season.seasonOver ? 'Against' : 'Pts against' },
        ]}
        value={sort}
        onChange={setSort}
      />
      <Card style={{ padding: 0, gap: 0 }}>
        <View style={{ flexDirection: 'row', gap: 9, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: c.head }}>
          <T kind="kicker" color={c.onHead} style={{ width: 22 }}>
            #
          </T>
          <T kind="kicker" color={c.onHead} style={{ flex: 1, marginLeft: 41 }}>
            Manager
          </T>
          <T kind="kicker" color={c.onHead} style={{ width: 48, textAlign: 'right' }}>
            W-L
          </T>
          <T kind="kicker" color={c.onHead} style={{ width: 68, textAlign: 'right' }}>
            {sort === 'pa' ? 'PA' : 'PF'}
          </T>
        </View>
        {teams.map((t, i) => {
          const seed = seedOf(t);
          const inPlayoffs = sort === 'final' ? t.final <= 3 : seed <= cut;
          const dim = sort !== 'final' && !inPlayoffs;
          return (
            <View key={t.espnId}>
              {sort === 'rec' && i === cut ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: c.goldSoft }}>
                  <View style={{ flex: 1, height: 1, backgroundColor: c.goldLine }} />
                  <T kind="kicker" color={c.champ}>
                    Playoff line
                  </T>
                  <View style={{ flex: 1, height: 1, backgroundColor: c.goldLine }} />
                </View>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={!t.manager}
                onPress={() => router.push({ pathname: '/manager/[id]', params: { id: t.manager! } })}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 9,
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: c.line,
                  backgroundColor: t.manager === me.id ? managerColor(managers, me.id, c) + '1F' : i % 2 ? c.alt : c.surface,
                  opacity: pressed ? 0.6 : 1,
                })}>
                <T style={{ width: 22, fontWeight: '700' }} color={inPlayoffs ? c.champ : c.muted}>
                  {sort === 'final' ? t.final : seed}
                </T>
                <Avatar id={t.manager} size={32} />
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <T muted={dim} numberOfLines={1} style={{ fontWeight: '600', flexShrink: 1 }}>
                    {managerName(managers, t.manager, t.owner)}
                  </T>
                  {sort === 'final' && t.final === 1 ? <Trophy size={17} color={c.champ} /> : sort !== 'final' && seed <= byes ? (
                    <T color={c.champ} style={{ fontSize: 11, fontWeight: '700', backgroundColor: c.goldSoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, overflow: 'hidden' }}>
                      BYE
                    </T>
                  ) : null}
                </View>
                <T muted={dim} style={[num, { width: 48, fontWeight: '600' }]}>
                  {rec(t)}
                </T>
                <T muted style={[num, { width: 68, fontSize: 14 }]}>
                  {(sort === 'pa' ? t.pa : t.pf).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                </T>
              </Pressable>
            </View>
          );
        })}
      </Card>
    </View>
  );
}

// Standings, every game of the chosen week, next week, the odds, then links to everything else.
function Live() {
  const { season, seasons, setViewYear } = useLeague();
  const c = useColors();
  const params = useLocalSearchParams<{ week?: string }>();
  const [picked, setPicked] = useState<number | null>(null);

  if (!season) {
    return (
      <Page header={<SiteHeader active="live" title="Season" />}>
        <Loading />
      </Page>
    );
  }

  const done = lastFinal(season);
  // Opens on the current week once its games are up.
  const current = season.weeks.find((x) => x.week === season.currentWeek && x.matchups.length)?.week;
  const week = picked ?? (params.week ? Number(params.week) : (current ?? done?.week ?? season.currentWeek));
  const w = season.weeks.find((x) => x.week === week);
  const b = season.seasonOver ? buildBracket(season) : null;
  const years = seasons.filter((s) => s.seasonOver || s.draft?.picks?.length).map((s) => s.season).sort((x, y) => x - y);
  const updated = new Date(season.updated.replace(/\+00:00$/, 'Z'));

  return (
    <Page header={<SiteHeader active="live" title="Season" kicker={`${season.season}${season.seasonOver ? ' · Final' : season.currentWeek > season.regularSeasonWeeks ? ' · Playoffs' : ` · Week ${season.currentWeek}`}`} />}>
      {years.length > 1 ? (
        <Chips
          options={years.map((y) => ({ key: y, label: String(y) }))}
          value={season.season}
          onChange={(y) => {
            setPicked(null);
            setViewYear(y);
          }}
        />
      ) : null}

      <View style={{ gap: Space.sm }}>
        <Standings key={season.season} season={season} />
        {season.seasonOver ? null : (
          <T kind="small" muted>
            Updated{' '}
            {updated.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
          </T>
        )}
      </View>

      {season.seasonOver && b && !b.projected ? (
        <View style={{ gap: Space.md }}>
          <Heading title="Title bracket" action={<More label="Bracket" color={c.muted} onPress={() => router.push('/bracket')} />} />
          <BracketRounds season={season} b={b} />
        </View>
      ) : null}

      <View style={{ gap: Space.md }}>
        <T kind="h2" accessibilityRole="header">
          {w?.playoff ? 'Playoffs, week' : 'Week'} {week}
        </T>
        <Chips
          round
          scroll
          options={season.weeks.map((x) => ({ key: x.week, label: String(x.week) }))}
          value={week}
          onChange={setPicked}
        />
        {w && w.matchups.length ? (
          w.matchups.map((m) => <GameCard key={m.key} m={m} round={w.playoff ? roundName(season, w.week, m) : undefined} />)
        ) : (
          <Empty title="No games this week" />
        )}
      </View>

      <NextWeekCard season={season} />

      <OddsCard season={season} />

      <Card style={{ gap: 0, paddingVertical: 0 }}>
        <LinkRow i={0} label="Playoff bracket" onPress={() => router.push('/bracket')} />
        <LinkRow i={1} label="Pick’em" onPress={() => router.push('/pickem')} />
        <LinkRow i={2} label="Weekly roundups" onPress={() => router.push('/articles')} />
        <LinkRow i={3} label="Power rankings" onPress={() => router.push('/rankings')} />
        <LinkRow i={4} label="Rosters and moves" onPress={() => router.push('/rosters')} />
        <LinkRow i={5} label="Analytics" onPress={() => router.push('/analytics')} />
        <LinkRow i={6} label="Draft recap" onPress={() => router.push('/draft')} />
        <LinkRow i={7} label="Data archive" onPress={() => Linking.openURL(`${SITE_URL}archive/`)} />
      </Card>
    </Page>
  );
}

export default viewed(Live);
