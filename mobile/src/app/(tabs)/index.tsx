import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Banner, RankLine, ScoreLines } from '@/components/cards';
import { ChampMoment } from '@/components/champ-moment';
import { GameHero } from '@/components/game-hero';
import { OffseasonHome } from '@/components/offseason';
import { PlayoffsBox, RoadToTitle, usePlayoffs, YourFinish } from '@/components/playoffs';
import { goSection, SiteHeader } from '@/components/site-header';
import { Card, Heading, Loading, More, Page, T } from '@/components/ui';
import { managerColor } from '@/lib/format';
import { useAllHistory } from '@/lib/history';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { useGameTime, useOffseasonPreview } from '@/lib/preview';
import { firstSentence, lastFinal, wireReport } from '@/lib/stats';
import { Radius, Space, useColors } from '@/lib/theme';
import type { Matchup, Week } from '@/lib/types';

const openGame = (m: Matchup) => router.push({ pathname: '/matchup/[key]', params: { key: m.key } });

// One game in a list, with the winner's or leader's color down the side.
function GameRow({ m, i, live, recap }: { m: Matchup; i: number; live?: boolean; recap?: boolean }) {
  const { managers } = useLeague();
  const c = useColors();
  const top = !m.away || m.home.score >= m.away.score ? m.home : m.away;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openGame(m)}
      style={({ pressed }) => ({
        paddingVertical: 11,
        paddingLeft: Space.md,
        paddingRight: Space.lg,
        gap: 6,
        borderLeftWidth: 6,
        borderLeftColor: top.score > 0 ? managerColor(managers, top.manager, c) : c.line,
        backgroundColor: i % 2 ? c.alt : c.surface,
        borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
        borderTopColor: c.line,
        opacity: pressed ? 0.6 : 1,
      })}>
      <ScoreLines m={m} />
      {live && !m.final && top.score > 0 ? (
        <T kind="small" color={c.live} style={{ fontWeight: '700' }}>
          LIVE
        </T>
      ) : null}
      {recap && m.recap ? (
        <T kind="small" muted numberOfLines={2}>
          {firstSentence(m.recap)}
        </T>
      ) : null}
    </Pressable>
  );
}

// This week's other games. The title games are in the gold box, and a finished week is in the recaps.
function AroundTheLeague({ week, myId }: { week: Week; myId: string | null }) {
  const playing = useGameTime();
  const po = usePlayoffs();
  const c = useColors();
  if (week.final) return null;
  const games = week.matchups.filter(
    (m) => m.away && (!myId || (m.home.manager !== myId && m.away.manager !== myId)) && !(po && m.type === 'WINNERS_BRACKET'),
  );
  if (!games.length) return null;
  return (
    <View style={{ gap: Space.md }}>
      <Heading title="Around the league" action={<More label="All games" color={c.muted} onPress={() => goSection(`/live?week=${week.week}`)} />} />
      <Card style={{ padding: 0, gap: 0 }}>
        {games.map((m, i) => (
          <GameRow key={m.key} m={m} i={i} live={playing} />
        ))}
      </Card>
    </View>
  );
}

// The newest weekly roundup: headline and subtitle, the rest a tap away.
function Feature() {
  const { articles } = useLeague();
  const c = useColors();
  const a = articles?.weeks.filter((x) => x.headline).at(-1);
  if (!a) return null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/article/[week]', params: { week: String(a.week) } })}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: c.edge })}>
      <View style={{ backgroundColor: c.turf, padding: Space.xl, gap: 10 }}>
        <T kind="small" color={c.onTurfMuted} style={{ fontWeight: '600' }}>
          Week {a.week} roundup
        </T>
        <T kind="title" color={c.onTurf} style={{ fontSize: 28 }}>
          {a.headline}
        </T>
      </View>
      <View style={{ backgroundColor: c.surface, paddingHorizontal: Space.xl, paddingVertical: Space.lg, gap: Space.md }}>
        {a.subtitle ? <T>{a.subtitle}</T> : null}
        <T style={{ fontWeight: '700' }}>Full roundup ›</T>
      </View>
    </Pressable>
  );
}

function RecapsPanel() {
  const { season } = useLeague();
  const c = useColors();
  const wk = lastFinal(season);
  if (!wk) return null;
  return (
    <Card style={{ gap: 0, padding: 0 }}>
      <View style={{ backgroundColor: c.head, paddingHorizontal: Space.lg, paddingVertical: Space.md }}>
        <T kind="h2" color={c.onHead} style={{ fontSize: 17 }} accessibilityRole="header">
          Week {wk.week} recaps
        </T>
      </View>
      {wk.matchups
        .filter((m) => m.away)
        .map((m, i) => (
          <GameRow key={m.key} m={m} i={i} recap />
        ))}
      <View style={{ paddingHorizontal: Space.lg, paddingVertical: 14, borderTopWidth: 1, borderTopColor: c.line }}>
        <More label="All recaps" onPress={() => goSection(`/live?week=${wk.week}`)} />
      </View>
    </Card>
  );
}

function Moves() {
  const { season, managers } = useLeague();
  const c = useColors();
  const w = wireReport(season, managers);
  if (!w) return null;
  const n = (x: number, one: string) => `${x} ${one}${x === 1 ? '' : 's'}`;
  const open = () => router.push({ pathname: '/site', params: { path: 'rosters/transactions', title: 'Transactions' } });
  return (
    <View style={{ gap: Space.md }}>
      <Heading title="Transactions" action={<More label="All moves" color={c.muted} onPress={open} />} />
      <Card style={{ gap: 2 }} onPress={open}>
        {w.fresh ? (
          <T>
            <T style={{ fontWeight: '700' }}>
              {n(w.adds, 'add')}, {n(w.drops, 'drop')}, {n(w.trades, 'trade')}
            </T>{' '}
            in the last 7 days
          </T>
        ) : null}
        <T muted>Latest: {w.items[0][1]}</T>
      </Card>
    </View>
  );
}

// Every championship banner, newest first.
function Champions() {
  const all = useAllHistory();
  const champs = all.filter((r) => r.place === 1).sort((a, b) => b.year - a.year);
  return (
    <View style={{ gap: Space.md }}>
      <Heading title="Hall of champions" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.lg }} contentContainerStyle={{ paddingHorizontal: Space.lg, gap: 10 }}>
        {champs.map((r) => (
          <Banner key={r.year} row={r} onPress={() => goSection(`/seasons?year=${r.year}`)} />
        ))}
      </ScrollView>
    </View>
  );
}

export default function Home() {
  const { season, articles, setViewYear } = useLeague();
  useFocusEffect(useCallback(() => setViewYear(null), [setViewYear])); // back from an old season
  const me = useMe();
  const c = useColors();
  const preview = useOffseasonPreview();
  const champ = useAllHistory()
    .filter((r) => r.place === 1)
    .sort((a, b) => b.year - a.year)[0];

  if (!season) {
    return (
      <Page header={<SiteHeader active="home" />}>
        <Loading />
      </Page>
    );
  }

  // The season is over once ESPN posts everyone's final place, and stays over until the next draft.
  if (season.seasonOver || preview) {
    return (
      <Page header={<SiteHeader active="home" />} footnote>
        <OffseasonHome />
        {champ ? <ChampMoment row={champ} test={!season.seasonOver} /> : null}
        <Champions />
      </Page>
    );
  }

  const week = season.weeks.find((w) => w.week === season.currentWeek) ?? season.weeks.at(-1);
  const mine = me.id ? week?.matchups.find((m) => m.home.manager === me.id || m.away?.manager === me.id) : undefined;
  const ranked = articles?.weeks.at(-1);

  return (
    <Page header={<SiteHeader active="home" />} footnote>
      {mine && me.id ? <GameHero m={mine} week={week!.week} myId={me.id} label="Your game" /> : null}
      {me.id ? <RoadToTitle myId={me.id} /> : null}
      {me.id ? <YourFinish myId={me.id} /> : null}
      <PlayoffsBox skip={mine?.key} />
      {week ? <AroundTheLeague week={week} myId={me.id} /> : null}
      <Champions />
      <Feature />
      <RecapsPanel />

      {ranked ? (
        <View style={{ gap: Space.md }}>
          <Heading title="Power rankings" action={<More label={`All ${ranked.rankings.length}`} color={c.muted} onPress={() => goSection('/rankings')} />} />
          <Card style={{ gap: 0, paddingVertical: 0 }}>
            {ranked.rankings.slice(0, 5).map((r, i) => (
              <RankLine key={r.espnId} r={r} i={i} />
            ))}
          </Card>
        </View>
      ) : null}

      <Moves />
    </Page>
  );
}
