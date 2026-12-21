import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BracketGameCard } from '@/components/bracket';
import { Banner, DropCap, RankTopCard, Table } from '@/components/cards';
import { goSection, SiteHeader } from '@/components/site-header';
import { Avatar, Card, Heading, Kicker, Loading, More, Page, Pill, T, YardLines } from '@/components/ui';
import { f1, f2, managerName, projTotal } from '@/lib/format';
import { buildBracket } from '@/lib/bracket';
import { useAllHistory } from '@/lib/history';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { analyzeLeague, teamNeeds } from '@/lib/needs';
import { allTimeRows, firstSentence, fmtPct, inProgress, lastFinal, wireReport, type AllTime } from '@/lib/stats';
import { Palette, Space, useColors } from '@/lib/theme';
import type { Matchup, Side } from '@/lib/types';

const P = Palette.dark;

// App-only extra above the site's front page: your game this week.
// During the playoffs (and once they're over): this round's bracket games, one tap from the bracket.
function PlayoffsPanel() {
  const { season } = useLeague();
  const b = useMemo(() => buildBracket(season), [season]);
  if (!season || !b || b.projected) return null;
  const reg = season.regularSeasonWeeks;
  const rw = season.settings?.playoffRoundWeeks || 1;
  const r = season.seasonOver ? b.rounds.length - 1 : Math.min(b.rounds.length - 1, Math.max(0, Math.floor((season.currentWeek - reg - 1) / rw)));
  const games = b.rounds[r].filter((g) => g.a && g.b);
  return (
    <View style={{ gap: Space.md }}>
      <Heading
        kicker={`${season.season} playoffs`}
        title={b.champion ? `${b.champion.team.name.trim()} wins it all` : b.names[r]}
        action={<More label="Full bracket" onPress={() => router.push('/bracket')} />}
      />
      {games.map((g, i) => (
        <BracketGameCard key={i} g={g} />
      ))}
    </View>
  );
}

function YourGame({ m, myId }: { m: Matchup; myId: string }) {
  const { managers } = useLeague();
  const c = useColors();
  const me = m.home.manager === myId ? m.home : m.away!;
  const opp = m.home.manager === myId ? m.away : m.home;
  const side = (s: Side, lead: boolean) => (
    <View style={{ flex: 1, alignItems: 'center', gap: 4 }}>
      <Avatar id={s.manager} size={48} />
      <T style={{ fontWeight: '700' }} numberOfLines={1}>
        {managerName(managers, s.manager, s.name)}
      </T>
      <T kind="display" style={{ fontSize: 34, lineHeight: 36 }} color={lead ? c.text : c.muted}>
        {f2(s.score)}
      </T>
      {!m.final ? (
        <T kind="small" muted>
          Proj {f1(projTotal(s))}
        </T>
      ) : null}
    </View>
  );
  return (
    <Card onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: m.key } })} style={{ gap: Space.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Kicker label="Your game" />
        <Pill label={m.final ? 'FINAL' : 'IN PROGRESS'} color={m.final ? c.turf : c.accent} />
      </View>
      {opp ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          {side(me, me.score >= opp.score)}
          <T kind="kicker" muted style={{ marginTop: 18 }}>
            vs
          </T>
          {side(opp, opp.score >= me.score)}
        </View>
      ) : (
        <T muted>Bye week</T>
      )}
    </Card>
  );
}

// App-only: the signed-in manager's weakest lineup spot, linking to the upgrade finder.
function NeedsTeaser({ myId }: { myId: string }) {
  const { season } = useLeague();
  const c = useColors();
  const league = useMemo(() => analyzeLeague(season), [season]);
  const mine = league.teams.find((t) => t.team.manager === myId);
  if (!league.ready || !mine) return null;
  const top = teamNeeds(league, mine.team.espnId, 1)[0];
  return (
    <Card onPress={() => router.push({ pathname: '/needs', params: { team: myId } })} style={{ gap: 6 }}>
      <Kicker label="Upgrade finder" />
      {top ? (
        <T style={{ fontSize: 16, lineHeight: 23 }}>
          Your weakest spot is <T style={{ fontWeight: '700' }}>{top.spot.slot}</T>
          {top.spot.player ? ` (${top.spot.player.name})` : ''}, {f1(Math.abs(top.spot.gap))} points a game below the league
          average.
        </T>
      ) : (
        <T>Every spot in your lineup is at or above the league average.</T>
      )}
      <View style={{ flexDirection: 'row', gap: Space.lg, flexWrap: 'wrap' }}>
        <T color={c.accentText} style={{ fontWeight: '700' }}>
          Needs and upgrades →
        </T>
        <T
          color={c.accentText}
          style={{ fontWeight: '700' }}
          onPress={() => router.push({ pathname: '/trade', params: { a: myId } })}>
          Trade calculator →
        </T>
      </View>
    </Card>
  );
}

// The site's front-page feature: the newest weekly roundup, magazine-cover style.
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
      <View style={{ borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: P.turf }}>
        <View
          style={{
            backgroundColor: P.turf,
            backgroundImage: `linear-gradient(180deg, ${P.turf}, ${P.turfDeep})`,
            padding: Space.xl,
            gap: Space.xl,
            borderBottomWidth: 5,
            borderBottomColor: P.accent,
          }}>
          <YardLines />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ gap: 4 }}>
              <Kicker label={`Week ${a.week} roundup`} color={P.onTurf} />
              <T kind="small" color="#C9D4E5" style={{ fontWeight: '600' }}>
                {articles?.season} season
              </T>
            </View>
            {no1 ? (
              <View style={{ alignItems: 'center', gap: 4 }}>
                <Avatar id={no1.manager} size={64} />
                <T color={P.onTurf} style={{ fontSize: 11, fontWeight: '700', letterSpacing: 1, textAlign: 'center' }}>
                  NO. 1{'\n'}
                  {managerName(managers, no1.manager, no1.name).toUpperCase()}
                </T>
              </View>
            ) : null}
          </View>
          <T kind="title" color={P.onTurf} style={{ fontSize: 42, lineHeight: 40 }}>
            {a.headline}
          </T>
        </View>
        <View style={{ backgroundColor: c.surface, padding: Space.xl, gap: Space.md }}>
          {a.subtitle ? <T style={{ fontWeight: '700', fontSize: 17, lineHeight: 24 }}>{a.subtitle}</T> : null}
          {paras.slice(0, 1).map((p, i) => (
            <DropCap key={i} text={p} />
          ))}
          <T color={c.accentText} style={{ fontWeight: '700' }}>
            Read the full story →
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
    <Card style={{ gap: 0, padding: Space.xl }}>
      <Kicker label="Recaps" />
      <T kind="display" style={{ fontSize: 28, marginTop: 6, marginBottom: 6 }}>
        Week {wk.week}
        {wk.playoff ? ' playoffs' : ''}
      </T>
      {wk.matchups.map((m, i) => {
        const [W, L] = !m.away || m.home.score >= m.away.score ? [m.home, m.away] : [m.away, m.home];
        return (
          <Pressable
            key={m.key}
            onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: m.key } })}
            style={{ paddingVertical: Space.md, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: c.line, gap: 2 }}>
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
      <View style={{ marginTop: Space.sm }}>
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
    <Card style={{ padding: Space.xl, gap: Space.md }}>
      <View style={{ gap: 6 }}>
        <Kicker label="Wire report" />
        <T kind="display" style={{ fontSize: 28 }}>
          Transactions
        </T>
      </View>
      <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: c.line, borderRadius: 8 }}>
        {[
          [w.adds, 'Adds'],
          [w.drops, 'Drops'],
          [w.trades, w.trades === 1 ? 'Trade' : 'Trades'],
        ].map(([n, l], i) => (
          <View
            key={String(l)}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderLeftWidth: i ? 1 : 0, borderLeftColor: c.line }}>
            <T kind="display" style={{ fontSize: 28, lineHeight: 30 }}>
              {n}
            </T>
            <T kind="small" muted>
              {l}
            </T>
          </View>
        ))}
      </View>
      <T kind="small" muted>
        {w.fresh ? 'Last 7 days' : 'Latest moves'}
      </T>
      {w.items.map(([label, text]) => (
        <View key={label} style={{ gap: 2 }}>
          <T kind="kicker" muted style={{ fontSize: 11 }}>
            {label}
          </T>
          <T style={{ fontSize: 15, lineHeight: 21 }}>{text}</T>
        </View>
      ))}
      <More
        label="Every transaction"
        onPress={() => router.push({ pathname: '/site', params: { path: 'rosters/transactions', title: 'Transactions' } })}
      />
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
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.xl }} contentContainerStyle={{ paddingHorizontal: Space.xl }}>
      <View style={{ width: 640 }}>
        <Table
          head={COLS.map((x) => x.label + (x.k === key ? (dir > 0 ? ' ▲' : ' ▼') : ''))}
          widths={COLS.map((x, j) => (j === 0 ? 120 : x.width))}
          rows={sorted.map((s) => COLS.map((x) => x.show(s, name(s))))}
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
  const c = useColors();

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
  const champs = years.map((y) => all.find((r) => r.year === y && r.place === 1)).filter(Boolean) as typeof all;

  return (
    <Page header={<SiteHeader active="home" />} footnote>
      {me.id && (mine || season) ? (
        <View style={{ gap: Space.md }}>
          {mine ? <YourGame m={mine} myId={me.id} /> : null}
          <NeedsTeaser myId={me.id} />
        </View>
      ) : null}

      <PlayoffsPanel />

      <View style={{ gap: Space.lg }}>
        <Feature />
        <RecapsPanel />
        <WirePanel />
      </View>

      {ranked ? (
        <View style={{ gap: Space.lg }}>
          <Heading
            kicker={`After week ${ranked.week}`}
            title="Power rankings"
            action={<More label="Full power rankings" onPress={() => goSection('/rankings')} />}
          />
          {ranked.rankings.slice(0, 5).map((r) => (
            <RankTopCard key={r.espnId} r={r} blurb={ranked.roasts?.[String(r.espnId)]} />
          ))}
        </View>
      ) : null}

      <View style={{ gap: Space.lg }}>
        <Heading
          kicker="Banners in the rafters"
          title="Hall of Champions"

        />
        <View style={{ marginHorizontal: -Space.xl }}>
          <View style={{ height: 6, backgroundColor: c.accent, marginHorizontal: Space.xl }} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: Space.xl + 8, gap: 12 }}>
            {champs.map((r) => (
              <Banner key={r.year} row={r} onPress={() => goSection(`/seasons?year=${r.year}`)} />
            ))}
          </ScrollView>
        </View>
      </View>

      <View style={{ gap: Space.lg }}>
        <Heading
          kicker="The record books"
          title="All-time standings"
          lede={`Regular-season records, ${years[0]}–${inProgress(season, all) ? `${season.season} (so far)` : years.at(-1)}. Playoff games don't count toward records.`}
        />
        <AllTimeTable />
      </View>
    </Page>
  );
}
