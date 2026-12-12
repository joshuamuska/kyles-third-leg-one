import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PostView } from '@/components/post';
import { Avatar, Card, Loading, Page, Pill, Section, T } from '@/components/ui';
import { ago, f1, f2, managerName, ord, rec, standingsSort } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { loadThreads, type Thread } from '@/lib/supabase';
import { Radius, Space, useColors } from '@/lib/theme';
import type { Matchup, Side } from '@/lib/types';

const proj = (s: Side) => s.starters.reduce((t, p) => t + (p.proj || 0), 0);

function SeeAll({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <T kind="small" color={c.accentText} style={{ fontWeight: '700' }} onPress={onPress}>
      {label} ›
    </T>
  );
}

// The big "your game" card: both managers, scores and projections.
function YourGame({ m, myId }: { m: Matchup; myId: string }) {
  const { managers } = useLeague();
  const c = useColors();
  const me = m.home.manager === myId ? m.home : m.away!;
  const opp = m.home.manager === myId ? m.away : m.home;
  const side = (s: Side, lead: boolean) => (
    <View style={{ flex: 1, alignItems: 'center', gap: 6 }}>
      <Avatar id={s.manager} size={56} />
      <T kind="h3" numberOfLines={1}>
        {managerName(managers, s.manager, s.name)}
      </T>
      <T kind="num" style={{ fontSize: 34, fontWeight: lead ? '800' : '500' }} color={lead ? c.text : c.muted}>
        {f2(s.score)}
      </T>
      {!m.final ? (
        <T kind="small" muted>
          Proj {f1(proj(s))}
        </T>
      ) : null}
    </View>
  );
  return (
    <Card
      style={{ paddingVertical: Space.xl, gap: Space.lg }}
      onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: m.key } })}>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: Space.sm }}>
        <Pill label={m.final ? 'FINAL' : 'IN PROGRESS'} color={m.final ? c.turf : c.accent} />
        {m.playoff ? <Pill label="PLAYOFFS" color={c.champ} /> : null}
      </View>
      {opp ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          {side(me, me.score >= opp.score)}
          <T kind="kicker" muted style={{ marginTop: 22 }}>
            vs
          </T>
          {side(opp, opp.score >= me.score)}
        </View>
      ) : (
        <T muted style={{ textAlign: 'center' }}>
          Bye week
        </T>
      )}
      <T kind="small" color={c.accentText} style={{ textAlign: 'center', fontWeight: '700' }}>
        Lineups & recap ›
      </T>
    </Card>
  );
}

// One line per game: "Kyle 6.00 – 13.00 Keith".
function ScoreRow({ m, first }: { m: Matchup; first: boolean }) {
  const { managers } = useLeague();
  const c = useColors();
  const a = m.home;
  const b = m.away;
  const name = (s: Side) => managerName(managers, s.manager, s.name);
  const aLead = !!b && a.score > b.score;
  const bLead = !!b && b.score > a.score;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: m.key } })}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Space.sm,
        paddingVertical: Space.md,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: c.line,
        opacity: pressed ? 0.6 : 1,
      })}>
      <Avatar id={a.manager} size={26} />
      <T style={{ flex: 1, fontWeight: aLead ? '700' : '400' }} numberOfLines={1}>
        {name(a)}
      </T>
      <T kind="num" style={{ fontSize: 15, fontWeight: aLead ? '800' : '500' }}>
        {f2(a.score)}
      </T>
      <T muted>–</T>
      <T kind="num" style={{ fontSize: 15, fontWeight: bLead ? '800' : '500' }}>
        {b ? f2(b.score) : ''}
      </T>
      <T style={{ flex: 1, textAlign: 'right', fontWeight: bLead ? '700' : '400' }} numberOfLines={1}>
        {b ? name(b) : 'Bye'}
      </T>
      {b ? <Avatar id={b.manager} size={26} /> : null}
    </Pressable>
  );
}

export default function Home() {
  const { season, articles, managers } = useLeague();
  const me = useMe();
  const c = useColors();
  const [latestPost, setLatestPost] = useState<Thread | null>(null);

  useFocusEffect(
    useCallback(() => {
      loadThreads(1)
        .then((t) => setLatestPost(t[0] ?? null))
        .catch(() => {});
    }, []),
  );

  if (!season) {
    return (
      <Page title="Kyle’s 3rd Leg">
        <Loading label="Loading the league…" />
      </Page>
    );
  }

  const week = season.weeks.find((w) => w.week === season.currentWeek) ?? season.weeks.at(-1);
  const games = week?.matchups ?? [];
  const mine = me.id ? games.find((m) => m.home.manager === me.id || m.away?.manager === me.id) : undefined;
  const others = games.filter((m) => m !== mine);
  const latest = articles?.weeks.filter((a) => a.headline).at(-1);
  const power = articles?.weeks.at(-1)?.rankings;
  const standings = [...season.teams].sort(standingsSort);
  const myTeam = me.id ? season.teams.find((t) => t.manager === me.id) : undefined;
  const myPower = myTeam ? power?.find((r) => r.espnId === myTeam.espnId) : undefined;
  const pfRank = myTeam ? [...season.teams].sort((a, b) => b.pf - a.pf).indexOf(myTeam) + 1 : 0;
  const champ = season.seasonOver ? season.teams.find((t) => t.final === 1) : undefined;
  const phase = season.seasonOver
    ? 'Season complete'
    : week?.playoff
      ? `Playoffs · Week ${week.week}`
      : week && week.week >= season.regularSeasonWeeks
        ? `Week ${week.week} · Last week of the regular season`
        : `Week ${week?.week ?? '–'} of ${season.regularSeasonWeeks}`;
  const cut = Math.min(standings.length, season.playoffTeams + 1);

  return (
    <Page>
      {/* League banner */}
      <View style={{ backgroundColor: c.turf, borderRadius: Radius.lg, padding: Space.xl, gap: 4 }}>
        <T kind="kicker" color="#FF8A88">
          {season.season} season
        </T>
        <T kind="title" color={c.onTurf}>
          Kyle’s 3rd Leg
        </T>
        <T color="#C9D4E5">{phase}</T>
      </View>

      {champ ? (
        <Card style={{ alignItems: 'center', borderColor: c.champ, borderWidth: 2, paddingVertical: Space.xl }}>
          <T kind="kicker" color={c.champ}>
            {season.season} champion
          </T>
          <Avatar id={champ.manager} size={72} />
          <T kind="h2">{managerName(managers, champ.manager, champ.owner)}</T>
          <T muted>
            {champ.name.trim()} · {rec(champ)}
          </T>
        </Card>
      ) : null}

      {me.id && mine ? (
        <Section title="Your game">
          <YourGame m={mine} myId={me.id} />
        </Section>
      ) : !me.id ? (
        <Card onPress={() => router.push('/settings')}>
          <T kind="h3">Pick your team</T>
          <T kind="small" muted>
            Tell the app who you are and your game shows up here first.
          </T>
        </Card>
      ) : null}

      {myTeam ? (
        <Card style={{ flexDirection: 'row', paddingVertical: Space.lg }}>
          {[
            ['Record', rec(myTeam)],
            ['Seed', myTeam.seed ? ord(myTeam.seed) : '–'],
            ['Points', pfRank ? ord(pfRank) : '–'],
            ['Power', myPower ? `#${myPower.rank}` : '–'],
          ].map(([label, value]) => (
            <View key={label} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
              <T kind="h2" style={{ fontSize: 20 }}>
                {value}
              </T>
              <T kind="small" muted>
                {label}
              </T>
            </View>
          ))}
        </Card>
      ) : null}

      {others.length && week ? (
        <Section
          title={mine ? 'Around the league' : `Week ${week.week} scores`}
          action={
            <SeeAll
              label="All games"
              onPress={() => router.push({ pathname: '/week/[week]', params: { week: String(week.week) } })}
            />
          }>
          <Card style={{ paddingVertical: Space.xs, gap: 0 }}>
            {others.map((m, i) => (
              <ScoreRow key={m.key} m={m} first={i === 0} />
            ))}
          </Card>
        </Section>
      ) : null}

      {latest ? (
        <Section title="Latest roundup" action={<SeeAll label="News" onPress={() => router.navigate('/news')} />}>
          <Card onPress={() => router.push({ pathname: '/article/[week]', params: { week: String(latest.week) } })}>
            <T kind="kicker" color={c.accentText}>
              Week {latest.week}
            </T>
            <T kind="h3" style={{ fontSize: 19 }}>
              {latest.headline}
            </T>
            {latest.subtitle ? (
              <T kind="small" muted numberOfLines={3}>
                {latest.subtitle}
              </T>
            ) : null}
          </Card>
        </Section>
      ) : null}

      <Section title="Playoff picture" action={<SeeAll label="Standings" onPress={() => router.navigate('/standings')} />}>
        <Card style={{ paddingVertical: Space.xs, gap: 0 }}>
          {standings.slice(0, cut).map((t, i) => (
            <Pressable
              key={t.espnId}
              onPress={() => t.manager && router.push({ pathname: '/manager/[id]', params: { id: t.manager } })}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: Space.md,
                paddingVertical: Space.sm + 2,
                borderTopWidth: i ? (i === season.playoffTeams ? 2 : StyleSheet.hairlineWidth) : 0,
                borderTopColor: i === season.playoffTeams ? c.accent : c.line,
              }}>
              <T kind="num" muted style={{ width: 26, fontSize: 15 }}>
                {t.seed || i + 1}
              </T>
              <Avatar id={t.manager} size={26} />
              <T style={{ flex: 1, fontWeight: t.manager === me.id ? '800' : '500' }} numberOfLines={1}>
                {managerName(managers, t.manager, t.owner)}
              </T>
              <T kind="num" style={{ fontSize: 15 }}>
                {rec(t)}
              </T>
            </Pressable>
          ))}
        </Card>
        <T kind="small" muted>
          Top {season.playoffTeams} make the playoffs. The first team out sits below the red line.
        </T>
      </Section>

      {latestPost ? (
        <Section title="From the forum" action={<SeeAll label="Forum" onPress={() => router.navigate('/forum')} />}>
          <Card
            onPress={() => router.push({ pathname: '/thread/[id]', params: { id: String(latestPost.id) } })}
            style={{ gap: Space.md }}>
            <PostView p={latestPost} />
            {latestPost.replies.length ? (
              <T kind="small" muted style={{ paddingLeft: 46 }}>
                {latestPost.replies.length} {latestPost.replies.length === 1 ? 'reply' : 'replies'} · last{' '}
                {ago(latestPost.replies[latestPost.replies.length - 1].created_at)}
              </T>
            ) : null}
          </Card>
        </Section>
      ) : null}

      <T kind="small" muted style={{ textAlign: 'center' }}>
        Scores update from ESPN once a day · last update {ago(season.updated.replace(/\+00:00$/, 'Z'))}
      </T>
    </Page>
  );
}
