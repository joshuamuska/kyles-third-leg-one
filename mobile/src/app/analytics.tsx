import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ChartRow, DivergeBar, FillBar, Key, Lines, RangeBar, Scatter, StackBar } from '@/components/charts';
import { openPlayer, PlayerPress } from '@/components/player-link';
import { Avatar, Card, Chips, Empty, HowItWorks, Loading, Page, PlayerImage, Section, Segments, Stat, T } from '@/components/ui';
import { analytics, MIN_GAMES, POSITIONS, type Analytics, type Ranked, type TeamStats } from '@/lib/analytics';
import { f1, f2, managerColor, managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { usePlayerStats } from '@/lib/player-stats';
import { Space, useColors, useScheme, useStripes } from '@/lib/theme';
import { MIN_POINTS, MIN_TOUCHES, usage, type Usage } from '@/lib/usage';

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${f1(Math.abs(n))}`;
const pct = (a: number, b: number) => `${b ? Math.round((a / b) * 100) : 0}%`;
const posLabel = (p: string) => (p === 'D/ST' ? 'DEF' : p);

function useNames() {
  const { managers } = useLeague();
  return {
    name: (t: TeamStats) => managerName(managers, t.team.manager, t.team.owner),
    color: (t: TeamStats) => managerColor(managers, t.team.manager),
  };
}

// A chart with its title and a line saying what it shows.
function Chart({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <Section title={title}>
      <T muted style={{ marginTop: -Space.sm }}>
        {note}
      </T>
      <Card style={{ gap: Space.md }}>{children}</Card>
    </Section>
  );
}

// Every score of the season, darker for higher.
function HeatMap({ a, teams, focus, onFocus }: { a: Analytics; teams: TeamStats[]; focus: number; onFocus: (id: number) => void }) {
  const c = useColors();
  const dark = useScheme() === 'dark';
  const { name } = useNames();
  const [cell, setCell] = useState<[number, number] | null>(null);
  const all = teams.flatMap((t) => t.scores.filter((x): x is number => x != null));
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  // One hue, light to dark (dark to light in dark mode), so higher always stands out from the page.
  const [from, to] = dark ? [[32, 42, 58], [147, 197, 253]] : [[226, 236, 250], [22, 64, 138]];
  const shade = (v: number) => {
    const k = (v - lo) / (hi - lo || 1);
    return `#${from.map((x, i) => Math.round(x + (to[i] - x) * k).toString(16).padStart(2, '0')).join('')}`;
  };
  const t = cell ? teams.find((x) => x.team.espnId === cell[0]) : undefined;
  const score = t && cell ? t.scores[cell[1]] : null;
  const key = t && cell ? t.keys[cell[1]] : null;
  return (
    <>
      <Pressable
        disabled={!key}
        onPress={() => key && router.push({ pathname: '/matchup/[key]', params: { key } })}
        style={{ minHeight: 24, flexDirection: 'row', alignItems: 'center' }}>
        {t && cell ? (
          <T>
            <T style={{ fontWeight: '700' }}>{name(t)}</T>, week {a.weeks[cell[1]]}: {score != null ? f2(score) : 'bye'}
            {key ? '  ›' : ''}
          </T>
        ) : (
          <T muted>Tap a square for the score.</T>
        )}
      </Pressable>
      <View style={{ gap: 2 }}>
        {teams.map((x) => (
          <View key={x.team.espnId} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <T numberOfLines={1} onPress={() => onFocus(x.team.espnId)} style={{ width: 58, fontSize: 12.5, fontWeight: x.team.espnId === focus ? '700' : '400' }}>
              {name(x)}
            </T>
            {x.scores.map((v, i) => {
              const on = cell?.[0] === x.team.espnId && cell[1] === i;
              return (
                <Pressable
                  key={i}
                  accessibilityLabel={`${name(x)}, week ${a.weeks[i]}: ${v != null ? f2(v) : 'bye'}`}
                  onPress={() => setCell([x.team.espnId, i])}
                  style={{ flex: 1, height: 28, borderRadius: 3, backgroundColor: v != null ? shade(v) : 'transparent', borderWidth: on ? 2 : v == null ? 1 : 0, borderColor: on ? c.text : c.line }}
                />
              );
            })}
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 2 }}>
          <View style={{ width: 58 }} />
          {a.weeks.map((w) => (
            <T key={w} muted style={{ flex: 1, textAlign: 'center', fontSize: 10, lineHeight: 14 }}>
              {w}
            </T>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T kind="small" muted>
          {Math.round(lo)}
        </T>
        <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundImage: `linear-gradient(90deg, ${shade(lo)}, ${shade(hi)})` }} />
        <T kind="small" muted>
          {Math.round(hi)} points
        </T>
      </View>
    </>
  );
}

function Teams({ a }: { a: Analytics }) {
  const dark = useScheme() === 'dark';
  const me = useMe();
  const { name, color } = useNames();
  const [picked, setPicked] = useState<number | null>(null);
  const [wk, setWk] = useState<number | null>(null);
  const mine = a.teams.find((t) => t.team.manager === me.id) ?? a.teams[0];
  const focus = picked ?? mine.team.espnId;
  const f = a.teams.find((t) => t.team.espnId === focus) ?? mine;
  const others = dark ? '#6B7280' : '#A3A8B0';
  const fill = (t: TeamStats) => (t === f ? color(t) : others);
  const by = (v: (t: TeamStats) => number) => [...a.teams].sort((x, y) => v(y) - v(x));
  const row = (t: TeamStats) => ({ label: name(t), on: t === f, onPress: () => setPicked(t.team.espnId) });
  const at = Math.min(wk ?? a.regular.length - 1, a.regular.length - 1);
  const place = by((t) => t.total[at]).indexOf(f) + 1;
  const luck = (t: TeamStats) => t.wins - t.expected;
  const maxLuck = Math.max(...a.teams.map((t) => Math.abs(luck(t))));
  const lo = Math.min(...a.teams.map((t) => t.low));
  const hi = Math.max(...a.teams.map((t) => t.high));
  const maxProj = Math.max(...a.teams.map((t) => Math.abs(t.proj)));
  const maxLeft = Math.max(...a.teams.map((t) => t.left));
  const maxPos = Math.max(...a.teams.flatMap((t) => POSITIONS.map((p) => t.byPos[p] ?? 0)));
  const src: [string, string][] = dark
    ? [['Drafted', '#5B9BF5'], ['Picked up', '#F0A93B'], ['Traded for', '#B98AF0']]
    : [['Drafted', '#2563C9'], ['Picked up', '#C77700'], ['Traded for', '#7B3FBF']];

  return (
    <>
      <View style={{ gap: Space.sm }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.lg }} contentContainerStyle={{ paddingHorizontal: Space.lg, gap: Space.md }}>
          {[mine, ...a.teams.filter((t) => t !== mine)].map((t) => (
            <Pressable key={t.team.espnId} accessibilityRole="button" accessibilityState={{ selected: t === f }} onPress={() => setPicked(t.team.espnId)} style={{ alignItems: 'center', gap: 4, opacity: t === f ? 1 : 0.5 }}>
              <Avatar id={t.team.manager} size={44} />
              <T kind="small" style={{ fontWeight: t === f ? '700' : '500' }}>
                {name(t)}
              </T>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {a.regular.length > 1 ? (
        <Chart title="Points race" note="Total points above or below the league average, regular season.">
          <T>
            <T style={{ fontWeight: '700' }}>{name(f)}</T> after week {a.regular[at]}: {signed(f.total[at])}, {place === 1 ? 'most' : `#${place}`} in the league
          </T>
          <Lines
            weeks={a.regular}
            selected={at}
            onSelect={setWk}
            series={a.teams.map((t) => ({ id: t.team.espnId, values: t.total, color: t === f ? color(t) : undefined }))}
          />
          <Key items={[{ label: name(f), color: color(f), line: true }, { label: 'Everyone else', color: others, line: true }]} />
        </Chart>
      ) : null}

      <Chart title="Luck" note="Wins above or below what each team’s scores earned against an average schedule.">
        <View>
          {by(luck).map((t) => (
            <ChartRow key={t.team.espnId} {...row(t)} value={signed(luck(t))} sub={`${t.wins} vs ${f1(t.expected)}`} valueWidth={58}>
              <DivergeBar value={luck(t)} max={maxLuck} />
            </ChartRow>
          ))}
        </View>
        <T kind="small" muted>
          Under each number: actual wins vs earned wins.
        </T>
      </Chart>

      <Chart title="Every score" note={`${dark ? 'Brighter' : 'Darker'} is higher.`}>
        <HeatMap a={a} teams={by((t) => t.avg)} focus={focus} onFocus={setPicked} />
      </Chart>

      <Chart title="Highs and lows" note="Lowest week, average (the dot) and highest week.">
        <View>
          {by((t) => t.avg).map((t) => (
            <ChartRow key={t.team.espnId} {...row(t)} value={f1(t.avg)} sub={`${Math.round(t.low)}–${Math.round(t.high)}`} valueWidth={56}>
              <RangeBar low={t.low} high={t.high} mid={t.avg} min={lo} max={hi} color={fill(t)} />
            </ChartRow>
          ))}
        </View>
      </Chart>

      <Chart title="Lineup calls" note="Points a week left on the bench. Shorter is better.">
        <View>
          {by((t) => -t.left).map((t) => (
            <ChartRow key={t.team.espnId} {...row(t)} value={f1(t.left)} sub={pct(t.actual, t.best)} valueWidth={44}>
              <FillBar value={t.left} max={maxLeft} color={fill(t)} />
            </ChartRow>
          ))}
        </View>
        <T kind="small" muted>
          Under each number: share of the best possible score.
        </T>
      </Chart>

      <Chart title="Points by position" note={`${name(f)}’s starters, points a week. The line is the league average.`}>
        <View>
          {POSITIONS.map((p) => {
            const v = f.byPos[p] ?? 0;
            return (
              <ChartRow key={p} label={posLabel(p)} labelWidth={40} value={f1(v)} sub={signed(v - (a.posAvg[p] ?? 0))}>
                <FillBar value={v} max={maxPos} mark={a.posAvg[p]} color={color(f)} />
              </ChartRow>
            );
          })}
        </View>
        <T kind="small" muted>
          The FLEX counts toward the position of whoever started there.
        </T>
      </Chart>

      <Chart title="Against projections" note="Points a week over or under what ESPN projected.">
        <View>
          {by((t) => t.proj).map((t) => (
            <ChartRow key={t.team.espnId} {...row(t)} value={signed(t.proj)} sub={`${t.beat} of ${t.games}`} valueWidth={56}>
              <DivergeBar value={t.proj} max={maxProj} />
            </ChartRow>
          ))}
        </View>
        <T kind="small" muted>
          Under each number: weeks over the projection.
        </T>
      </Chart>

      <Chart title="Where points come from" note="How each team got the players who scored its points.">
        <Key items={src.map(([label, col]) => ({ label, color: col }))} />
        <View>
          {by((t) => t.source.draft / (t.actual || 1)).map((t) => (
            <ChartRow key={t.team.espnId} {...row(t)} value={pct(t.source.draft, t.source.draft + t.source.pickup + t.source.trade)} sub="drafted" valueWidth={52}>
              <StackBar parts={[t.source.draft, t.source.pickup, t.source.trade].map((value, i) => ({ value, color: src[i][1] }))} />
            </ChartRow>
          ))}
        </View>
      </Chart>
      <HowItWorks>
        Finished weeks only. Earned wins: each regular-season week, the share of the other nine teams your score would have beaten, added up. Lineup
        calls compare what you started with the best lineup from your starters and bench that week, not counting IR. Drafted includes keepers. A player
        you drafted, dropped and added back counts as drafted.
      </HowItWorks>
    </>
  );
}

type Board = 'over' | 'under' | 'hot' | 'steady' | 'swingy';
const BOARDS: { key: Board; label: string; note: string }[] = [
  { key: 'over', label: 'Beating it', note: 'Most points a game over projection.' },
  { key: 'under', label: 'Falling short', note: 'Most points a game under projection.' },
  { key: 'hot', label: 'Hot', note: 'Last three games against his own average.' },
  { key: 'steady', label: 'Steady', note: 'Smallest swing for his scoring, at least 10 points a game.' },
  { key: 'swingy', label: 'Boom or bust', note: 'Biggest week-to-week swing, in points.' },
];

function Players({ a }: { a: Analytics }) {
  const { season, managers } = useLeague();
  const c = useColors();
  const stripe = useStripes();
  const [pos, setPos] = useState<string>('All');
  const [board, setBoard] = useState<Board>('over');
  const [dot, setDot] = useState<number | null>(null);
  const list = a.players.filter((p) => pos === 'All' || p.pos === pos);
  const sel = list.find((p) => p.id === dot);
  const val: Record<Board, (p: Ranked) => number> = {
    over: (p) => p.s.diff,
    under: (p) => -p.s.diff,
    hot: (p) => p.s.last3 - p.s.avg,
    steady: (p) => (p.s.avg >= 10 ? -p.s.sd / p.s.avg : -Infinity),
    swingy: (p) => p.s.sd,
  };
  const ranked = [...list].filter((p) => Number.isFinite(val[board](p)) && (board === 'steady' || val[board](p) > 0)).sort((x, y) => val[board](y) - val[board](x)).slice(0, 10);
  const show = (p: Ranked): [string, string] =>
    board === 'over' || board === 'under'
      ? [signed(p.s.diff), `${board === 'over' ? p.s.over.length : p.s.under.length} of ${p.s.rated.length} ${board}`]
      : board === 'hot'
        ? [signed(p.s.last3 - p.s.avg), `${f1(p.s.last3)} last 3`]
        : [`±${f1(p.s.sd)}`, `${f1(p.s.avg)} a game`];
  const ownerOf = (p: Ranked) => {
    const t = season?.teams.find((x) => x.espnId === p.owner);
    return t ? managerName(managers, t.manager, t.owner) : 'Free agent';
  };
  return (
    <>
      <Chips options={['All', ...POSITIONS].map((p) => ({ key: p, label: posLabel(p) }))} value={pos} onChange={setPos} />

      <Chart title="Projected vs actual" note="Each dot is a player. Above the line, he’s beating ESPN’s projections.">
        <Pressable disabled={!sel} onPress={() => sel && openPlayer(sel.id)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {sel ? (
            <>
              <PlayerImage p={sel} size={36} />
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '700' }} numberOfLines={1}>
                  {sel.name}
                </T>
                <T kind="small" muted>
                  {f1(sel.s.avg)} a game, projected {f1(sel.s.avgProj)}
                </T>
              </View>
              <T muted>›</T>
            </>
          ) : (
            <T muted>Tap a dot to see who it is.</T>
          )}
        </Pressable>
        <Scatter dots={list.map((p) => ({ id: p.id, x: p.s.avgProj, y: p.s.avg }))} selected={dot} onSelect={setDot} />
        <Key items={[{ color: c.up, label: 'Over projection' }, { color: c.down, label: 'Under projection' }]} />
      </Chart>

      <Section title="Leaderboards">
        <Chips options={BOARDS.map(({ key, label }) => ({ key, label }))} value={board} onChange={setBoard} />
        <T muted>{BOARDS.find((b) => b.key === board)!.note}</T>
        {ranked.length ? (
          <Card style={{ gap: 0, paddingVertical: 0 }}>
            {ranked.map((p, i) => {
              const [v, sub] = show(p);
              return (
                <PlayerPress key={p.id} id={p.id} name={p.name} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: 9, ...stripe(i) }}>
                  <T kind="num" muted style={{ width: 20, fontSize: 14 }}>
                    {i + 1}
                  </T>
                  <PlayerImage p={p} size={34} />
                  <View style={{ flex: 1 }}>
                    <T style={{ fontWeight: '600' }} numberOfLines={1}>
                      {p.name}
                    </T>
                    <T kind="small" muted numberOfLines={1}>
                      {p.rank ? `${posLabel(p.pos)}${p.rank}` : posLabel(p.pos)} · {ownerOf(p)}
                    </T>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T kind="num" color={board === 'steady' || board === 'swingy' ? undefined : board === 'under' ? c.down : c.up} style={{ fontSize: 16 }}>
                      {v}
                    </T>
                    <T muted style={{ fontSize: 11.5 }}>
                      {sub}
                    </T>
                  </View>
                </PlayerPress>
              );
            })}
          </Card>
        ) : (
          <T muted>Nobody qualifies yet.</T>
        )}
      </Section>
      <HowItWorks>
        Players with at least {MIN_GAMES} finished games while on a team in the league. Byes and weeks a player was out don’t count. The swing is the
        standard deviation of his weekly points; Steady ranks it against his average so high scorers aren’t penalized.
      </HowItWorks>
    </>
  );
}

function Projections({ a }: { a: Analytics }) {
  const c = useColors();
  const all = a.proj.reduce((x, p) => ({ g: x.g + p.games, b: x.b + p.beat, m: x.m + p.miss * p.games }), { g: 0, b: 0, m: 0 });
  const maxMiss = Math.max(...a.proj.map((p) => p.miss));
  const maxDiff = Math.max(...a.proj.map((p) => Math.abs(p.diff)));
  return (
    <>
      <Section title="ESPN’s projections">
        <Card style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Stat big value={pct(all.b, all.g)} label="Players beat it" align="center" />
          <Stat big value={all.g ? f1(all.m / all.g) : '–'} label="Average miss" align="center" />
          <Stat big value={pct(a.favorites.won, a.favorites.games)} label="Favorite wins" align="center" />
        </Card>
        <T kind="small" muted>
          {all.g.toLocaleString('en-US')} player games. ESPN’s projected winner won {a.favorites.won} of {a.favorites.games} league games.
        </T>
      </Section>

      <Chart title="How often players beat it" note="Share of games over ESPN’s projection.">
        <Key items={[{ color: c.up, label: 'Over' }, { color: c.down, label: 'Under' }]} />
        <View>
          {a.proj.map((p) => (
            <ChartRow key={p.pos} label={posLabel(p.pos)} labelWidth={40} value={pct(p.beat, p.games)}>
              <StackBar parts={[{ value: p.beat, color: c.up }, { value: p.games - p.beat, color: c.down }]} />
            </ChartRow>
          ))}
        </View>
      </Chart>

      <Chart title="Which way they miss" note="Average points over or under the projection.">
        <View>
          {a.proj.map((p) => (
            <ChartRow key={p.pos} label={posLabel(p.pos)} labelWidth={40} value={signed(p.diff)}>
              <DivergeBar value={p.diff} max={maxDiff} />
            </ChartRow>
          ))}
        </View>
      </Chart>

      <Chart title="How far off" note="Average gap between projected and actual points, either way.">
        <View>
          {a.proj.map((p) => (
            <ChartRow key={p.pos} label={posLabel(p.pos)} labelWidth={40} value={f1(p.miss)}>
              <FillBar value={p.miss} max={maxMiss} color={c.muted} />
            </ChartRow>
          ))}
        </View>
      </Chart>
      <HowItWorks>
        Every finished game by a player on a team in a league matchup, starters and bench. Byes and players ruled out don’t count. The favorite is the
        team whose starters had the higher projected total.
      </HowItWorks>
    </>
  );
}

const USAGE_POS = ['All', 'RB', 'WR', 'TE'];

// Ten players, each with a bar under his name. Tap one for his page.
function TopList({ rows, bar }: { rows: { p: Usage; value: string; sub: string }[]; bar: (p: Usage) => ReactNode }) {
  const { season, managers } = useLeague();
  const ownerOf = (id: number | null) => {
    const t = season?.teams.find((x) => x.espnId === id);
    return t ? managerName(managers, t.manager, t.owner) : 'Free agent';
  };
  if (!rows.length) return <T muted>Nobody qualifies yet.</T>;
  return (
    <View style={{ gap: 14 }}>
      {rows.map(({ p, value, sub }, i) => (
        <PlayerPress key={p.id} id={p.id} name={`${p.name}: ${value}, ${sub}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <T kind="num" muted style={{ width: 20, fontSize: 14 }}>
            {i + 1}
          </T>
          <PlayerImage p={p} size={34} />
          <View style={{ flex: 1, gap: 4 }}>
            <T numberOfLines={1} style={{ fontWeight: '600', fontSize: 14.5, lineHeight: 19 }}>
              {p.name}
            </T>
            <View style={{ flexDirection: 'row' }}>{bar(p)}</View>
            <T muted numberOfLines={1} style={{ fontSize: 11.5, lineHeight: 15 }}>
              {p.pos} · {ownerOf(p.owner)}
              {sub ? ` · ${sub}` : ''}
            </T>
          </View>
          <T kind="num" style={{ width: 44, textAlign: 'right' }}>
            {value}
          </T>
        </PlayerPress>
      ))}
    </View>
  );
}

function UsageCharts() {
  const { season } = useLeague();
  const dark = useScheme() === 'dark';
  const { file, loading } = usePlayerStats(season);
  const [pos, setPos] = useState('All');
  const all = useMemo(() => (season && file ? usage(file, season) : []), [season, file]);
  if (!file) return loading ? <Loading /> : <Empty title="Couldn’t load NFL stats" body="Check your connection and try again." />;
  const list = all.filter((p) => pos === 'All' || p.pos === pos);
  const top = (v: (p: Usage) => number, ok: (p: Usage) => boolean = () => true) =>
    list.filter((p) => ok(p) && v(p) > 0).sort((x, y) => v(y) - v(x)).slice(0, 10);
  const [first, second] = dark ? ['#5B9BF5', '#F0A93B'] : ['#2563C9', '#C77700'];

  const targets = top((p) => p.targets);
  const work = top((p) => (p.carries + p.targets) / p.games, (p) => p.games >= MIN_GAMES);
  const perTouch = top((p) => p.perTouch, (p) => p.touches >= MIN_TOUCHES);
  const tds = top((p) => p.tdShare, (p) => p.pts >= MIN_POINTS);
  const maxWork = work.length ? (work[0].carries + work[0].targets) / work[0].games : 1;
  return (
    <>
      <Chips options={USAGE_POS.map((p) => ({ key: p, label: p }))} value={pos} onChange={setPos} />

      <Chart title="Target leaders" note="Passes thrown his way this season.">
        <TopList
          rows={targets.map((p) => ({ p, value: String(p.targets), sub: `${f1(p.targets / p.games)} a game` }))}
          bar={(p) => <FillBar thin value={p.targets} max={targets[0].targets} color={first} />}
        />
      </Chart>

      <Chart title="Points per touch" note={`Fantasy points for every carry or catch, at least ${MIN_TOUCHES} touches.`}>
        <TopList
          rows={perTouch.map((p) => ({ p, value: p.perTouch.toFixed(2), sub: `${p.touches} touches` }))}
          bar={(p) => <FillBar thin value={p.perTouch} max={perTouch[0].perTouch} color={first} />}
        />
        {pos === 'All' ? (
          <T kind="small" muted>
            A catch is worth a point on its own, so receivers fill this list. Pick RB to compare backs.
          </T>
        ) : null}
      </Chart>

      <Chart title="Workload" note="Carries and targets a game.">
        <Key items={[{ label: 'Carries', color: first }, { label: 'Targets', color: second }]} />
        <TopList
          rows={work.map((p) => ({ p, value: f1((p.carries + p.targets) / p.games), sub: `${f1(p.carries / p.games)} car, ${f1(p.targets / p.games)} tgt` }))}
          bar={(p) => {
            const share = (p.carries + p.targets) / p.games / maxWork;
            return (
              <>
                <View style={{ flex: share, flexDirection: 'row' }}>
                  <StackBar height={8} parts={[{ value: p.carries, color: first }, { value: p.targets, color: second }]} />
                </View>
                <View style={{ flex: 1 - share }} />
              </>
            );
          }}
        />
      </Chart>

      <Chart title="Touchdown dependent" note={`Share of his points that came from touchdowns, at least ${MIN_POINTS} points.`}>
        <TopList
          rows={tds.map((p) => ({ p, value: `${Math.round(p.tdShare * 100)}%`, sub: `${p.tds} TD${p.tds === 1 ? '' : 's'}` }))}
          bar={(p) => <FillBar thin value={p.tdShare} max={1} color={first} />}
        />
      </Chart>
      <HowItWorks>
        Running backs, receivers and tight ends in finished games, on a team or not. It covers anyone who’s been drafted, rostered or added this
        season, plus the most-owned free agents. A touch is a carry or a catch. Touchdowns count rushing and receiving scores at the league’s
        points per touchdown.
      </HowItWorks>
    </>
  );
}

// The season in charts: teams, players, how players are used, and ESPN's projections.
export default function AnalyticsScreen() {
  const { season } = useLeague();
  const [view, setView] = useState<'teams' | 'players' | 'usage' | 'proj'>('teams');
  const a = useMemo(() => (season ? analytics(season) : null), [season]);
  if (!season || !a)
    return (
      <Page>
        <Loading />
      </Page>
    );
  if (!a.weeks.length)
    return (
      <Page>
        <Empty title="No finished weeks yet" body="Charts start after week 1." />
      </Page>
    );
  return (
    <Page>
      <Segments
        options={[
          { key: 'teams', label: 'Teams' },
          { key: 'players', label: 'Players' },
          { key: 'usage', label: 'Usage' },
          { key: 'proj', label: 'ESPN' },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'teams' ? <Teams a={a} /> : view === 'players' ? <Players a={a} /> : view === 'usage' ? <UsageCharts /> : <Projections a={a} />}
    </Page>
  );
}
