import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Key, StackBar, WeekBars } from '@/components/charts';
import { Avatar, Card, Empty, HowItWorks, Loading, Page, Pill, PlayerImage, Section, Stat, T } from '@/components/ui';
import { f1, f2, managerColor, managerName, ord, slotName, statusLabel } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { AVAIL_LABEL, availability } from '@/lib/needs';
import { fullLog, seasonStats, statLine, usePlayerStats } from '@/lib/player-stats';
import { mean, playerProfile, summarize, type LogRow } from '@/lib/players';
import { Radius, Space, useColors, useScheme, useStripes } from '@/lib/theme';

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${f1(Math.abs(n))}`;
const openGame = (key: string | null) => key && router.push({ pathname: '/matchup/[key]', params: { key } });
const vs = (opp: string) => (opp.startsWith('@') ? opp : `vs ${opp}`);
const plural = (n: number, s: string) => `${n} ${s}${n === 1 ? '' : 's'}`;

// How often he beats ESPN's projection, or falls short of it.
function AgainstCard({ kind, n, of, by }: { kind: 'over' | 'under'; n: number; of: number; by: number }) {
  const c = useColors();
  const over = kind === 'over';
  return (
    <Card style={{ flex: 1, gap: 2, padding: 14, borderTopWidth: 5, borderTopColor: over ? c.up : c.down }}>
      <T kind="kicker" muted style={{ letterSpacing: 0.8 }}>
        {over ? '▲ Over' : '▼ Under'}
      </T>
      <T kind="display" style={{ fontSize: 36 }}>
        {of ? `${Math.round((n / of) * 100)}%` : '–'}
      </T>
      <T kind="small" style={{ fontWeight: '600' }}>
        {n} of {plural(of, 'game')}
      </T>
      <T kind="small" muted>
        {n ? `by ${f1(by)} on average` : over ? 'Hasn’t beaten one yet' : 'Hasn’t missed one yet'}
      </T>
    </Card>
  );
}

// A player: where he is now, his season, how he does against ESPN's projections, and every week.
export default function PlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { season, managers } = useLeague();
  const c = useColors();
  const dark = useScheme() === 'dark';
  const stripe = useStripes();
  const [picked, setPicked] = useState<number | null>(null);
  const { file } = usePlayerStats(season);

  if (!season)
    return (
      <Page>
        <Loading />
      </Page>
    );
  const p = playerProfile(season, Number(id));
  if (!p)
    return (
      <Page>
        <Stack.Screen options={{ title: 'Player' }} />
        <Empty title="No stats for this player" />
      </Page>
    );

  const teamOf = (espnId: number | null | undefined) => season.teams.find((t) => t.espnId === espnId);
  const nameOf = (espnId: number | null | undefined) => {
    const t = teamOf(espnId);
    return t ? managerName(managers, t.manager, t.owner) : 'Unknown';
  };
  const nfl = file?.players[String(p.id)];
  const log = fullLog(p.log, nfl, season);
  const s = summarize(log);
  const n = s.games.length;
  const rated = s.rated.length;
  const totals = seasonStats(log, p.pos);
  const owner = teamOf(p.owner);
  const color = owner ? managerColor(managers, owner.manager) : '#5B6370';
  const avail = availability(p.injury);
  const total = p.total ?? s.games.reduce((a, g) => a + g.pts, 0);
  const gp = p.gp ?? n;
  const perGame = p.avg ?? s.avg;
  const missing = Math.max(0, gp - n);

  const now = log.find((g) => !g.final);
  const nowProj = now?.proj ?? p.projWeek;
  const nowPts = now && now.pts !== 0 ? now.pts : null;
  const onBye = now?.status === 'bye';

  const started = s.games.filter((g) => g.started);
  const benched = s.games.filter((g) => !g.started && g.key);

  // Every finished week, with a gap where he was hurt, on bye, or not in a league game.
  const byWeek = new Map(log.map((g) => [g.week, g]));
  const why = (g?: LogRow) => (!g ? (nfl ? 'Didn’t play' : 'Not in a league game') : g.status === 'bye' ? 'Bye' : 'Didn’t play');
  const bars = season.weeks
    .filter((w) => w.final)
    .map((w) => {
      const g = byWeek.get(w.week);
      return g?.played ? { week: w.week, pts: g.pts, proj: g.proj || null } : { week: w.week, pts: null, proj: null, note: why(g) };
    });
  const sel = picked ?? s.games.at(-1)?.week ?? null;
  const selRow = sel != null ? byWeek.get(sel) : undefined;

  const extras: [string, string, string?, (() => void)?][] = [];
  if (n) {
    extras.push(['Best week', f1(s.best!.pts), `Week ${s.best!.week}`, () => openGame(s.best!.key)]);
    extras.push(['Worst week', f1(s.worst!.pts), `Week ${s.worst!.week}`, () => openGame(s.worst!.key)]);
    if (n >= 4) extras.push(['Last 3 games', f1(s.last3), `${signed(s.last3 - s.avg)} vs average`]);
    if (n >= 4) extras.push(['Typical swing', `±${f1(s.sd)}`, 'points a week']);
    // Only worth showing for someone who's been both.
    if (started.length && benched.length) extras.push(['When started', f1(mean(started.map((g) => g.pts))), plural(started.length, 'game')]);
    if (started.length && benched.length) extras.push(['On the bench', f1(mean(benched.map((g) => g.pts))), plural(benched.length, 'game')]);
  }

  return (
    <Page contentStyle={{ gap: Space.xl }}>
      <Stack.Screen options={{ title: p.pos === 'D/ST' ? 'Defense' : 'Player' }} />

      <View
        style={{
          borderRadius: Radius.xl,
          borderWidth: 1,
          borderColor: dark ? 'rgba(255,255,255,0.08)' : c.line,
          backgroundColor: c.surface,
          backgroundImage: `linear-gradient(120deg, ${color}${dark ? '66' : '3D'} 0%, ${color}0D 75%)`,
          padding: 18,
          gap: Space.lg,
          overflow: 'hidden',
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <PlayerImage p={p} size={84} />
          <View style={{ flex: 1, gap: 3 }}>
            <T kind="display" numberOfLines={2} style={{ fontSize: 28 }} accessibilityRole="header">
              {p.name}
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <T muted style={{ fontWeight: '600' }}>
                {p.pos}
                {p.nfl && p.nfl !== 'FA' ? ` · ${p.nfl}` : ''}
              </T>
              {avail !== 'ok' ? <Pill label={AVAIL_LABEL[avail].toUpperCase()} color={avail === 'questionable' ? c.champ : c.accent} /> : null}
              {onBye ? <Pill label="BYE" /> : null}
            </View>
          </View>
        </View>
        {owner ? (
          <Pressable
            accessibilityRole="button"
            disabled={!owner.manager}
            onPress={() => router.push({ pathname: '/manager/[id]', params: { id: owner.manager! } })}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, opacity: pressed ? 0.6 : 1 })}>
            <Avatar id={owner.manager} size={30} />
            <T style={{ flex: 1, fontWeight: '600' }}>{nameOf(owner.espnId)}’s team</T>
            <T muted>›</T>
          </Pressable>
        ) : (
          <T style={{ fontWeight: '600' }}>
            Free agent
            {p.owned != null ? <T muted> · on {Math.round(p.owned)}% of ESPN teams</T> : null}
          </T>
        )}
      </View>

      {!season.seasonOver && (now || nowProj) ? (
        <Card onPress={now?.key ? () => openGame(now.key) : undefined} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T kind="kicker" muted>
              Week {season.currentWeek}
              {now?.opp ? ` · ${vs(now.opp)}` : ''}
            </T>
            <T kind="small" muted>
              {onBye ? 'On bye' : now?.key ? (now.started ? `Starting at ${slotName(now.slot)}` : now.slot === 'IR' ? 'On IR' : 'On the bench') : owner ? 'No league game' : 'Available'}
            </T>
          </View>
          <View style={{ flexDirection: 'row', gap: 26 }}>
            <Stat big value={nowPts != null ? f1(nowPts) : '–'} label="Points" align="flex-end" />
            <Stat big value={nowProj ? f1(nowProj) : '–'} label="Projected" align="flex-end" />
          </View>
        </Card>
      ) : null}

      <Section title={`${season.season} SEASON`}>
        <Card style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Stat big value={f1(total)} label="Points" align="center" />
          <Stat big value={gp ? f1(perGame) : '–'} label="Per game" align="center" />
          <Stat big value={rated ? f1(s.avgProj) : '–'} label="Proj/game" align="center" />
          <Stat big value={p.rank ? `${p.pos === 'D/ST' ? 'DEF' : p.pos}${p.rank}` : '–'} label="Rank" align="center" />
        </Card>
      </Section>

      {totals.length ? (
        <Section title="NFL STATS">
          <Card style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: Space.lg, columnGap: 0 }}>
            {totals.map(([label, value, sub]) => (
              <View key={label} style={{ width: '33.33%', alignItems: 'center' }}>
                <T kind="display" style={{ fontSize: 24 }}>
                  {value}
                </T>
                <T kind="small" style={{ fontWeight: '600', fontSize: 12.5 }}>
                  {label}
                </T>
                {sub ? (
                  <T muted style={{ fontSize: 11.5 }}>
                    {sub}
                  </T>
                ) : null}
              </View>
            ))}
          </Card>
        </Section>
      ) : null}

      {rated ? (
        <Section title="AGAINST PROJECTIONS">
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <AgainstCard kind="over" n={s.over.length} of={rated} by={s.overBy} />
            <AgainstCard kind="under" n={s.under.length} of={rated} by={s.underBy} />
          </View>
          <View style={{ flexDirection: 'row' }}>
            <StackBar
              height={10}
              parts={[
                { value: s.over.length, color: c.up },
                { value: rated - s.over.length - s.under.length, color: c.muted },
                { value: s.under.length, color: c.down },
              ]}
            />
          </View>
          <T kind="small" muted>
            Overall, {f1(Math.abs(s.diff))} points a game {s.diff >= 0 ? 'better' : 'worse'} than projected.
          </T>
        </Section>
      ) : null}

      {n ? (
        <Section title="WEEK BY WEEK">
          <Card style={{ gap: Space.md }}>
            <Pressable disabled={!selRow?.key} onPress={() => selRow && openGame(selRow.key)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}>
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '700' }}>
                  Week {sel}
                  {selRow?.opp ? ` ${vs(selRow.opp)}` : ''}
                </T>
                <T kind="small" muted>
                  {selRow?.key ? `${nameOf(selRow.espnId)}’s ${selRow.started ? 'lineup' : 'bench'}` : 'Not in a league game'}
                </T>
              </View>
              {selRow?.played ? (
                <T kind="small" muted>
                  <T kind="display" style={{ fontSize: 22 }}>
                    {f2(selRow.pts)}
                  </T>{' '}
                  {selRow.proj ? `proj ${f1(selRow.proj)}` : 'no projection'}
                </T>
              ) : (
                <T muted>{why(selRow)}</T>
              )}
              {selRow?.key ? <T muted>  ›</T> : null}
            </Pressable>
            {selRow?.played && selRow.stats ? (
              <T kind="small" style={{ marginTop: -4 }}>
                {statLine(selRow.stats, p.pos) || 'No stats'}
              </T>
            ) : null}
            <WeekBars data={bars} selected={sel} onSelect={setPicked} />
            <Key
              items={[
                { color: c.up, label: 'Beat it' },
                { color: c.down, label: 'Fell short' },
                { label: 'Projection', line: true },
              ]}
            />
          </Card>
        </Section>
      ) : null}

      {extras.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {extras.map(([label, value, sub, go]) => (
            <Card key={label} onPress={go} style={{ flexGrow: 1, flexBasis: '45%', gap: 0, padding: 14 }}>
              <T kind="small" muted style={{ fontWeight: '600' }}>
                {label}
              </T>
              <T kind="display" style={{ fontSize: 26 }}>
                {value}
              </T>
              {sub ? (
                <T kind="small" muted>
                  {sub}
                </T>
              ) : null}
            </Card>
          ))}
        </View>
      ) : null}

      {log.length ? (
        <Section title="GAME LOG">
          <Card style={{ gap: 0, paddingVertical: 0 }}>
            <View style={{ flexDirection: 'row', gap: Space.sm, paddingVertical: 9, marginHorizontal: -Space.lg, paddingHorizontal: Space.lg, backgroundColor: c.head }}>
              {(['Wk', 'Game', 'Pts', 'Proj', '+/−'] as const).map((h, i) => (
                <T key={h} kind="small" color={c.onHead} style={[{ fontWeight: '700' }, i === 0 ? { width: 26 } : i === 1 ? { flex: 1 } : { width: 45, textAlign: 'right' }]}>
                  {h}
                </T>
              ))}
            </View>
            {[...log].reverse().map((g, i) => {
              const d = g.pts - g.proj;
              const shown = g.played && (g.final || g.pts !== 0);
              const line = shown ? statLine(g.stats, p.pos) : '';
              return (
                <Pressable
                  key={g.week}
                  accessibilityRole="button"
                  disabled={!g.key}
                  onPress={() => openGame(g.key)}
                  style={({ pressed }) => ({ paddingVertical: 9, ...stripe(i), opacity: pressed ? 0.6 : 1 })}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm }}>
                  <T kind="num" style={{ width: 26, fontSize: 14 }}>
                    {g.week}
                  </T>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {g.key ? <Avatar id={teamOf(g.espnId)?.manager} size={24} /> : <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: c.line }} />}
                      <T kind="small" muted={!g.started} numberOfLines={1} style={{ flex: 1, fontWeight: g.started ? '600' : '400' }}>
                        {g.opp ? `${vs(g.opp)}${g.key ? ' · ' : ''}` : ''}
                        {!g.key ? '' : g.started ? slotName(g.slot).replace('D/ST', 'DEF') : g.slot === 'IR' ? 'IR' : 'Bench'}
                        {g.status ? <T kind="small" muted> · {statusLabel(g.status)}</T> : null}
                      </T>

                  </View>
                  <T kind="num" muted={!shown} style={{ width: 45, textAlign: 'right', fontSize: 14 }}>
                    {shown ? f1(g.pts) : '–'}
                  </T>
                  <T kind="num" muted style={{ width: 45, textAlign: 'right', fontSize: 14, fontWeight: '400' }}>
                    {g.proj ? f1(g.proj) : '–'}
                  </T>
                  <T kind="num" color={!g.final || !shown || !g.proj ? c.muted : d >= 0 ? c.up : c.down} style={{ width: 45, textAlign: 'right', fontSize: 14 }}>
                    {g.final && shown && g.proj ? signed(d) : '–'}
                  </T>
                  </View>
                  {line ? (
                    <T muted style={{ fontSize: 12, lineHeight: 16, marginLeft: 66 }}>
                      {line}
                    </T>
                  ) : null}
                </Pressable>
              );
            })}
          </Card>
          {log.some((g) => !g.key) ? (
            <T kind="small" muted>
              An empty circle means a week outside any league matchup.
            </T>
          ) : null}
          {missing && !nfl ? (
            <T kind="small" muted>
              {missing === 1 ? 'One game isn’t' : `${missing} games aren’t`} listed because {p.pos === 'D/ST' ? 'they weren’t' : 'he wasn’t'} in a league matchup that week. Season points and per game count {missing === 1 ? 'it' : 'them'}.
            </T>
          ) : null}
        </Section>
      ) : null}

      {p.pick || p.moves.length ? (
        <Section title="DRAFT AND MOVES">
          <Card style={{ gap: 0, paddingVertical: 0 }}>
            {[
              ...p.moves.map((m) => ({
                key: m.t.id + m.action,
                who: m.to ?? m.from,
                line:
                  m.action === 'trade'
                    ? `Traded from ${nameOf(m.from)} to ${nameOf(m.to)}`
                    : m.action === 'add'
                      ? `Picked up by ${nameOf(m.to)}`
                      : `Dropped by ${nameOf(m.from)}`,
                sub: `${new Date(m.t.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}${m.action === 'drop' && m.since ? ` · ${f1(m.since)} points since` : ''}`,
              })),
              ...(p.pick
                ? [
                    {
                      key: 'draft',
                      who: p.pick.espnId,
                      line: p.pick.keeper ? `Kept by ${nameOf(p.pick.espnId)}` : `Drafted by ${nameOf(p.pick.espnId)}`,
                      sub: `Round ${p.pick.round}${p.pick.keeper ? '' : `, ${ord(p.pick.overall)} overall`}`,
                    },
                  ]
                : []),
            ].map((r, i) => (
              <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: 10, ...stripe(i) }}>
                <Avatar id={teamOf(r.who)?.manager} size={28} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '600' }}>{r.line}</T>
                  <T kind="small" muted>
                    {r.sub}
                  </T>
                </View>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}

      <HowItWorks>
        Projections are ESPN’s from before each game. Over, under and the weekly numbers cover finished games, on a team or not. Byes and
        missed games don’t count, and neither do games ESPN had no projection for. Proj/game is the average for those same weeks. Rank is by season points among rostered
        players, drafted players and the most-owned free agents. Typical swing is the standard deviation of the weekly points.
      </HowItWorks>
    </Page>
  );
}
