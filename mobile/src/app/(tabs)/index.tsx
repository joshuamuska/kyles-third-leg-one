import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Banner, DropCap, RankTopCard, Table } from '@/components/cards';
import { GameHero, roundName } from '@/components/game-hero';
import { PlayoffsBox, RoadToTitle } from '@/components/playoffs';
import { goSection, SiteHeader } from '@/components/site-header';
import { Avatar, Card, Heading, Kicker, Loading, More, Page, T } from '@/components/ui';
import { f2, managerColor, managerName } from '@/lib/format';
import { useAllHistory } from '@/lib/history';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { useGameTime } from '@/lib/preview';
import { allTimeRows, firstSentence, fmtPct, inProgress, lastFinal, wireReport, type AllTime } from '@/lib/stats';
import { Radius, Space, useColors } from '@/lib/theme';
import type { Week } from '@/lib/types';

// Everyone else's games this week, the leader's color down the side.
function AroundTheLeague({ week, myId }: { week: Week; myId: string | null }) {
  const { managers, season } = useLeague();
  const c = useColors();
  const playing = useGameTime();
  const games = week.matchups.filter((m) => m.away && (!myId || (m.home.manager !== myId && m.away.manager !== myId)));
  if (!season || !games.length) return null;
  return (
    <View style={{ gap: Space.md }}>
      <Heading title="AROUND THE LEAGUE" action={<More label="All games" color={c.muted} onPress={() => goSection(`/live?week=${week.week}`)} />} />
      <Card style={{ padding: 0, gap: 0 }}>
        {games.map((m, i) => {
          const [a, b] = m.home.score >= m.away!.score ? [m.home, m.away!] : [m.away!, m.home];
          const started = a.score > 0;
          return (
            <Pressable
              key={m.key}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: m.key } })}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', opacity: pressed ? 0.6 : 1, backgroundColor: i % 2 ? c.alt : c.surface, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: c.line })}>
              <View style={{ width: 6, height: 40, borderTopRightRadius: 3, borderBottomRightRadius: 3, backgroundColor: started ? managerColor(managers, a.manager) : c.line }} />
              <View style={{ flex: 1, marginLeft: 12, paddingRight: Space.lg, paddingVertical: Space.md, flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '700', fontSize: 16 }}>
                    {managerName(managers, a.manager, a.name)} {started ? f2(a.score) : ''}
                  </T>
                  <T kind="small" muted style={{ fontSize: 13.5 }}>
                    {started ? '' : 'vs '}
                    {managerName(managers, b.manager, b.name)}
                    {started ? ` ${f2(b.score)}` : ''}
                    {week.playoff ? ` · ${roundName(season, week.week, m)}` : ''}
                  </T>
                </View>
                {m.final ? (
                  <T kind="kicker" muted>
                    Final
                  </T>
                ) : started && playing ? (
                  <T kind="display" color={c.live} style={{ fontSize: 14, letterSpacing: 0.5 }}>
                    LIVE
                  </T>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </Card>
    </View>
  );
}

// The black strip across the top of a panel.
function PanelHead({ label, title }: { label: string; title: string }) {
  const c = useColors();
  return (
    <View style={{ backgroundColor: c.head, paddingHorizontal: Space.xl, paddingTop: 14, paddingBottom: 12, gap: 2 }}>
      <Kicker label={label} color={c.onTurfMuted} />
      <T kind="display" color={c.onHead}>
        {title}
      </T>
    </View>
  );
}

// The newest weekly roundup, magazine-cover style.
function Feature() {
  const { articles, managers } = useLeague();
  const c = useColors();
  const a = articles?.weeks.filter((x) => x.headline).at(-1);
  if (!a) return null;
  const no1 = a.rankings[0];
  const paras = a.paragraphs ?? [];
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/article/[week]', params: { week: String(a.week) } })}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      <View style={{ borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: c.edge }}>
        <View style={{ backgroundColor: c.turf, padding: Space.xl, gap: Space.lg }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ gap: 4 }}>
              <Kicker label={`Week ${a.week} roundup`} color={c.onTurfMuted} />
              <T kind="small" color={c.onTurfMuted} style={{ fontWeight: '600' }}>
                {articles?.season} season
              </T>
            </View>
            {no1 ? (
              <View style={{ alignItems: 'center', gap: 4 }}>
                <Avatar id={no1.manager} size={64} />
                <T color={c.onTurf} style={{ fontSize: 11, fontWeight: '700', letterSpacing: 1, textAlign: 'center' }}>
                  NO. 1{'\n'}
                  {managerName(managers, no1.manager, no1.name).toUpperCase()}
                </T>
              </View>
            ) : null}
          </View>
          <T kind="title" color={c.onTurf} style={{ fontSize: 31, lineHeight: 40 }}>
            {a.headline}
          </T>
        </View>
        <View style={{ backgroundColor: c.surface, padding: Space.xl, gap: Space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
          {a.subtitle ? <T style={{ fontWeight: '700', fontSize: 17, lineHeight: 24 }}>{a.subtitle}</T> : null}
          {paras.slice(0, 1).map((p, i) => (
            <DropCap key={i} text={p} />
          ))}
          <T style={{ fontWeight: '700' }}>
            Read the full story ›
          </T>
        </View>
      </View>
    </Pressable>
  );
}

function RecapsPanel() {
  const { season, managers } = useLeague();
  const c = useColors();
  const wk = lastFinal(season);
  if (!wk) return null;
  return (
    <Card style={{ gap: 0, padding: 0 }}>
      <PanelHead label="Recaps" title={`Week ${wk.week}${wk.playoff ? ' playoffs' : ''}`} />
      {wk.matchups.map((m, i) => {
        const [W, L] = !m.away || m.home.score >= m.away.score ? [m.home, m.away] : [m.away, m.home];
        return (
          <Pressable
            key={m.key}
            onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: m.key } })}
            style={{
              paddingVertical: 14,
              paddingHorizontal: Space.lg,
              borderLeftWidth: 5,
              borderLeftColor: managerColor(managers, W.manager),
              backgroundColor: i % 2 ? c.alt : c.surface,
              borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
              borderTopColor: c.line,
              gap: 2,
            }}>
            {[W, L].map((s, j) =>
              s ? (
                <View key={j} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <T style={{ fontWeight: j ? '500' : '700' }} muted={!!j}>
                    {managerName(managers, s.manager, s.name)}
                  </T>
                  <T kind="num" muted={!!j} style={{ fontWeight: j ? '600' : '700' }}>
                    {f2(s.score)}
                  </T>
                </View>
              ) : null,
            )}
            {m.recap ? (
              <T kind="small" muted numberOfLines={2}>
                {firstSentence(m.recap)}
              </T>
            ) : null}
          </Pressable>
        );
      })}
      <View style={{ paddingHorizontal: Space.xl, paddingVertical: 14, borderTopWidth: 1, borderTopColor: c.line }}>
        <More label="Full recaps and lineups" onPress={() => goSection(`/live?week=${wk.week}`)} />
      </View>
    </Card>
  );
}

function WirePanel() {
  const { season, managers } = useLeague();
  const c = useColors();
  const w = wireReport(season, managers);
  if (!w) return null;
  return (
    <Card style={{ padding: 0, gap: 0 }}>
      <PanelHead label="Wire report" title="Transactions" />
      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: c.alt }}>
        {[
          [w.adds, 'Adds'],
          [w.drops, 'Drops'],
          [w.trades, w.trades === 1 ? 'Trade' : 'Trades'],
        ].map(([n, l], i) => (
          <View
            key={String(l)}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderLeftWidth: i ? 1 : 0, borderLeftColor: c.line }}>
            <T kind="display" style={{ fontSize: 26 }}>
              {n}
            </T>
            <T kind="small" muted>
              {l}
            </T>
          </View>
        ))}
      </View>
      <T style={{ fontWeight: '700', paddingHorizontal: Space.xl, paddingTop: 14, paddingBottom: 6 }}>{w.fresh ? 'Last 7 days' : 'Latest moves'}</T>
      {w.items.map(([label, text], i) => (
        <View key={label} style={{ gap: 3, paddingHorizontal: Space.xl, paddingVertical: Space.md, backgroundColor: i % 2 ? c.surface : c.alt, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
          <T kind="kicker" style={{ fontSize: 11.5 }}>
            {label}
          </T>
          <T style={{ fontSize: 15, lineHeight: 21 }}>{text}</T>
        </View>
      ))}
      <View style={{ paddingHorizontal: Space.xl, paddingVertical: 14, borderTopWidth: 1, borderTopColor: c.line }}>
      <More
        label="Every transaction"
        onPress={() => router.push({ pathname: '/site', params: { path: 'rosters/transactions', title: 'Transactions' } })}
      />
      </View>
    </Card>
  );
}

const COLS: { k: keyof AllTime | 'name'; label: string; width: number | 'flex'; show: (s: AllTime, name: string) => string | number; asc?: boolean }[] = [
  { k: 'name', label: 'Manager', width: 'flex', show: (_, n) => n },
  { k: 'seasons', label: 'Seasons', width: 62, show: (s) => s.seasons },
  { k: 'w', label: 'Record', width: 60, show: (s) => `${s.w}-${s.l}` },
  { k: 'p', label: 'Win %', width: 64, show: (s) => fmtPct(s.p) },
  { k: 'titles', label: 'Titles', width: 46, show: (s) => s.titles },
  { k: 'top3', label: 'Top 3', width: 46, show: (s) => s.top3 },
  { k: 'po', label: 'Playoffs', width: 60, show: (s) => s.po },
  { k: 'avg', label: 'Avg finish', width: 74, show: (s) => (s.avg == null ? '–' : s.avg.toFixed(1)), asc: true },
];

function AllTimeTable() {
  const { managers, season, history } = useLeague();
  const [key, setKey] = useState<string>('p');
  const [dir, setDir] = useState(-1);
  const rows = allTimeRows(managers, history, season);
  const val = (s: AllTime) => (key === 'name' ? managers[s.id].name : ((s as Record<string, unknown>)[key] as number) ?? -1);
  const sorted = [...rows].sort((a, b) => {
    const x = val(a);
    const y = val(b);
    return (x > y ? 1 : x < y ? -1 : 0) * dir || b.p - a.p;
  });
  const name = (s: AllTime) => `${managers[s.id].name}${managers[s.id].status === 'former' ? ' (former)' : ''}`;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.lg }} contentContainerStyle={{ paddingHorizontal: Space.lg }}>
      <View style={{ width: 640 }}>
        <Table
          head={COLS.map((x) => x.label + (x.k === key ? (dir > 0 ? ' ▲' : ' ▼') : ''))}
          widths={COLS.map((x, j) => (j === 0 ? 120 : x.width))}
          rows={sorted.map((s) => COLS.map((x) => x.show(s, name(s))))}
          bar={(i) => managerColor(managers, sorted[i].id)}
          onPressHead={(j) => {
            const k = COLS[j].k;
            if (k === key) setDir(-dir);
            else {
              setKey(k);
              setDir(COLS[j].asc || k === 'name' ? 1 : -1);
            }
          }}
          onPressRow={(i) => router.push({ pathname: '/manager/[id]', params: { id: sorted[i].id } })}
        />
      </View>
    </ScrollView>
  );
}

export default function Home() {
  const { season, articles } = useLeague();
  const me = useMe();
  const all = useAllHistory();

  if (!season) {
    return (
      <Page header={<SiteHeader active="home" />}>
        <Loading label="Loading the league…" />
      </Page>
    );
  }

  const week = season.weeks.find((w) => w.week === season.currentWeek) ?? season.weeks.at(-1);
  const mine = me.id ? week?.matchups.find((m) => m.home.manager === me.id || m.away?.manager === me.id) : undefined;
  const ranked = articles?.weeks.at(-1);
  const years = [...new Set(all.map((r) => r.year))].sort((a, b) => a - b);
  const champs = [...years].reverse().map((y) => all.find((r) => r.year === y && r.place === 1)).filter(Boolean) as typeof all;

  return (
    <Page header={<SiteHeader active="home" />} footnote>
      {mine && me.id ? <GameHero m={mine} week={week!.week} myId={me.id} label="Your game" /> : null}
      {me.id ? <RoadToTitle myId={me.id} /> : null}
      <PlayoffsBox />
      {week ? <AroundTheLeague week={week} myId={me.id} /> : null}

      <View style={{ gap: Space.md }}>
        <Heading title="HALL OF CHAMPIONS" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.lg }} contentContainerStyle={{ paddingHorizontal: Space.lg, gap: 10 }}>
          {champs.map((r) => (
            <Banner key={r.year} row={r} onPress={() => goSection(`/seasons?year=${r.year}`)} />
          ))}
        </ScrollView>
      </View>

      <View style={{ gap: Space.lg }}>
        <Feature />
        <RecapsPanel />
        <WirePanel />
      </View>

      {ranked ? (
        <View style={{ gap: Space.lg }}>
          <Heading
            kicker={`After week ${ranked.week}`}
            title="POWER RANKINGS"
            action={<More label="All" onPress={() => goSection('/rankings')} />}
          />
          {ranked.rankings.slice(0, 5).map((r) => (
            <RankTopCard key={r.espnId} r={r} blurb={ranked.roasts?.[String(r.espnId)]} />
          ))}
        </View>
      ) : null}

      <View style={{ gap: Space.lg }}>
        <Heading
          title="ALL-TIME STANDINGS"
          lede={`Regular-season records, ${years[0]}–${inProgress(season, all) ? season.season : years.at(-1)}`}
        />
        <AllTimeTable />
      </View>
    </Page>
  );
}
