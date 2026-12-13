import { router } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { SiteHeader } from '@/components/site-header';
import { Avatar, Button, Card, EspnButton, Divider, Heading, Kicker, Loading, More, Page, Pill, PlayerImage, Stat, T } from '@/components/ui';
import { f1, f2, managerName, ord, projTotal, rec, slotName, slotRank } from '@/lib/format';
import { espnLinks, openEspn } from '@/lib/espn';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { analyzeLeague, AVAIL_LABEL, playsNow, teamNeeds, type Rated } from '@/lib/needs';
import { Space, useColors } from '@/lib/theme';

// The signed-in manager's own page: this week, the lineup they actually set on ESPN (with start/sit
// suggestions), the whole roster, needs, and recent moves.

const LINEUP_SLOTS = ['QB', 'RB', 'WR', 'TE', 'RB/WR/TE', 'FLEX', 'D/ST', 'K'];
const eligibleFor = (slot: string) => (slot === 'RB/WR/TE' || slot === 'FLEX' ? ['RB', 'WR', 'TE'] : [slot]);

function PlayerRow({ p, slot, right, first }: { p: Rated; slot?: string; right?: ReactNode; first?: boolean }) {
  const c = useColors();
  const tags: [string, string][] = [];
  if (p.avail !== 'ok') tags.push([AVAIL_LABEL[p.avail].toUpperCase(), p.avail === 'questionable' ? c.champ : c.accent]);
  if (p.byeThisWeek) tags.push(['BYE', c.muted]);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: Space.md,
        paddingVertical: 9,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: c.line,
      }}>
      {slot ? (
        <T kind="small" muted style={{ width: 40, fontWeight: '700' }}>
          {slotName(slot)}
        </T>
      ) : null}
      <PlayerImage p={p} size={32} />
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: '600' }} numberOfLines={1}>
          {p.name}
        </T>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <T kind="small" muted>
            {p.pos} · {p.nfl}
          </T>
          {tags.map(([t, col]) => (
            <Pill key={t} label={t} color={col} style={{ fontSize: 9.5 }} />
          ))}
        </View>
      </View>
      {right ?? (
        <View style={{ alignItems: 'flex-end' }}>
          <T kind="num" style={{ fontSize: 15 }}>
            {f1(p.q)}
          </T>
          <T muted style={{ fontSize: 10.5 }}>
            per game
          </T>
        </View>
      )}
    </View>
  );
}


export default function MyTeam() {
  const { season, managers, articles } = useLeague();
  const me = useMe();
  const c = useColors();
  const league = useMemo(() => analyzeLeague(season), [season]);

  if (!season) {
    return (
      <Page header={<SiteHeader active="team" title="My team" />}>
        <Loading />
      </Page>
    );
  }
  const mine = me.id ? league.teams.find((t) => t.team.manager === me.id) : undefined;
  if (!me.id || !mine) {
    return (
      <Page header={<SiteHeader active="team" title="My team" />}>
        <Heading big title="My team" lede="Tell the app who you are and this page becomes your team: your game, your lineup, your roster and your moves." />
        <Button label="Pick your team" onPress={() => router.push('/settings')} />
      </Page>
    );
  }

  const team = mine.team;
  const roster = season.rosters?.find((r) => r.espnId === team.espnId)?.players ?? [];
  const rated = new Map(mine.players.map((p) => [p.id, p]));
  const withSlot = roster
    .map((r) => ({ slot: r.slot, p: rated.get(r.id) }))
    .filter((x): x is { slot: string; p: Rated } => !!x.p);
  const starters = withSlot.filter((x) => LINEUP_SLOTS.includes(x.slot)).sort((a, b) => slotRank(a.slot) - slotRank(b.slot));
  const bench = withSlot.filter((x) => x.slot === 'BE').sort((a, b) => b.p.q - a.p.q);
  const ir = withSlot.filter((x) => x.slot === 'IR');

  const week = season.weeks.find((w) => w.week === season.currentWeek);
  const game = week?.matchups.find((m) => m.home.manager === me.id || m.away?.manager === me.id);
  const mySide = game ? (game.home.manager === me.id ? game.home : game.away!) : null;
  const opp = game ? (game.home.manager === me.id ? game.away : game.home) : null;
  // Start/sit uses ESPN's projection for this week (from the matchup), and skips anyone whose game
  // has already started: points on the board mean he's locked.
  const thisWeek = new Map((mySide ? [...mySide.starters, ...(mySide.bench ?? [])] : []).map((p) => [p.id, p]));
  const projOf = (p: Rated) => (playsNow(p) ? (thisWeek.get(p.id)?.proj ?? p.q) : 0);
  const locked = (p: Rated) => (thisWeek.get(p.id)?.pts ?? 0) !== 0;
  const swaps: { out: Rated; in: Rated; slot: string; gain: number }[] = [];
  const usedBench = new Set<number>();
  if (game && !game.final) {
    for (const s of starters) {
      if (locked(s.p)) continue;
      const elig = eligibleFor(s.slot);
      const cur = projOf(s.p);
      const better = bench
        .filter((b) => !usedBench.has(b.p.id) && !locked(b.p) && playsNow(b.p) && elig.includes(b.p.pos) && projOf(b.p) > cur + 1)
        .sort((a, b) => projOf(b.p) - projOf(a.p))[0];
      if (better) {
        usedBench.add(better.p.id);
        swaps.push({ out: s.p, in: better.p, slot: s.slot, gain: projOf(better.p) - cur });
      }
    }
  }
  // Starters in the ESPN lineup who can't play and that no bench swap covers.
  const swapped = new Set(swaps.map((x) => x.out.id));
  const stuck = game && !game.final ? starters.filter((x) => !playsNow(x.p) && !locked(x.p) && !swapped.has(x.p.id)) : [];
  const power = articles?.weeks.at(-1)?.rankings.find((r) => r.espnId === team.espnId);
  const pfRank = [...season.teams].sort((a, b) => b.pf - a.pf).indexOf(team) + 1;
  const need = teamNeeds(league, team.espnId, 1)[0];
  const moves = (season.transactions ?? [])
    .filter((x) => x.moves.some((m) => m.team === team.espnId || (m as { to?: number }).to === team.espnId))
    .slice(0, 6);
  const name = managerName(managers, me.id, team.owner);

  return (
    <Page header={<SiteHeader active="team" title="My team" />} footnote>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.lg }}>
        <Avatar id={me.id} size={72} />
        <View style={{ flex: 1, gap: 8 }}>
          <Kicker label={`${name}'s team`} />
          <T kind="title" style={{ fontSize: 38, lineHeight: 42 }}>
            {team.name.trim()}
          </T>
        </View>
      </View>
      <Card style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: Space.lg }}>
        <Stat value={rec(team)} label="Record" align="center" />
        <Stat value={team.seed ? ord(team.seed) : '–'} label="Seed" align="center" />
        <Stat value={ord(pfRank)} label="Points" align="center" />
        <Stat value={power ? `#${power.rank}` : '–'} label="Power" align="center" />
        <Stat value={`#${mine.totalRank}`} label="Roster" align="center" />
      </Card>

      {game && mySide ? (
        <View style={{ gap: Space.md }}>
          <Heading kicker={`Week ${week!.week}`} title="This week" />
          <Card onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: game.key } })} style={{ gap: Space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                <Avatar id={me.id} size={44} />
                <T kind="display" style={{ fontSize: 32, lineHeight: 34 }}>
                  {f2(mySide.score)}
                </T>
                {!game.final ? (
                  <T kind="small" muted>
                    Proj {f1(projTotal(mySide))}
                  </T>
                ) : null}
              </View>
              <T kind="kicker" muted>
                vs
              </T>
              <View style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                {opp ? <Avatar id={opp.manager} size={44} /> : null}
                <T kind="display" style={{ fontSize: 32, lineHeight: 34 }} color={c.muted}>
                  {opp ? f2(opp.score) : 'Bye'}
                </T>
                {opp && !game.final ? (
                  <T kind="small" muted>
                    {managerName(managers, opp.manager, opp.name)} · proj {f1(projTotal(opp))}
                  </T>
                ) : null}
              </View>
            </View>
            {!game.final ? (
              <T kind="small" muted style={{ textAlign: 'center' }}>
                {season.liveUpdated ? 'Live from ESPN as of ' : 'Scores from ESPN as of '}
                {new Date(season.liveUpdated ?? season.updated.replace(/\+00:00$/, 'Z')).toLocaleTimeString(undefined, {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
                {season.liveUpdated ? '; updates every minute during games.' : '.'}
              </T>
            ) : null}
            <T kind="small" color={c.accentText} style={{ textAlign: 'center', fontWeight: '700' }}>
              Lineups and recap →
            </T>
          </Card>
        </View>
      ) : null}

      <View style={{ gap: Space.md }}>
        <Heading title="Your lineup" lede="As it's set on ESPN. Lineup changes happen in ESPN: the button opens your team there." />
        <EspnButton kind="primary" label="Set lineup in ESPN" url={espnLinks.team(team.espnId, season.season)} />
        {swaps.length || stuck.length ? (
          <Card style={{ gap: Space.sm, borderColor: c.accent }}>
            <Kicker label="Lineup check" />
            {swaps.map((s) => (
              <T key={s.out.id} style={{ fontSize: 15, lineHeight: 21 }}>
                Start <T style={{ fontWeight: '700', fontSize: 15 }}>{s.in.name}</T> over {s.out.name} at {slotName(s.slot)}
                {playsNow(s.out) ? '' : ` (${s.out.byeThisWeek ? 'bye' : AVAIL_LABEL[s.out.avail].toLowerCase()})`}: ESPN projects about{' '}
                {f1(s.gain)} more points this week.
              </T>
            ))}
            {stuck.map((s) => (
              <T key={s.p.id} style={{ fontSize: 15, lineHeight: 21 }}>
                <T style={{ fontWeight: '700', fontSize: 15 }}>{s.p.name}</T> ({slotName(s.slot)}) is{' '}
                {s.p.byeThisWeek ? 'on bye' : AVAIL_LABEL[s.p.avail].toLowerCase()} and nobody on your bench can fill in. Team needs has
                waiver options.
              </T>
            ))}
          </Card>
        ) : null}
        <Card style={{ gap: 0, paddingVertical: Space.xs }}>
          {starters.map((s, i) => (
            <PlayerRow key={s.p.id} p={s.p} slot={s.slot} first={i === 0} />
          ))}
        </Card>
      </View>

      <View style={{ gap: Space.md }}>
        <Heading title="Bench" />
        <Card style={{ gap: 0, paddingVertical: Space.xs }}>
          {bench.length ? (
            bench.map((s, i) => <PlayerRow key={s.p.id} p={s.p} first={i === 0} />)
          ) : (
            <T muted style={{ paddingVertical: Space.md }}>
              Nobody on the bench.
            </T>
          )}
        </Card>
        {ir.length ? (
          <>
            <Kicker label="Injured reserve" />
            <Card style={{ gap: 0, paddingVertical: Space.xs }}>
              {ir.map((s, i) => (
                <PlayerRow key={s.p.id} p={s.p} first={i === 0} />
              ))}
            </Card>
          </>
        ) : null}
      </View>

      <View style={{ gap: Space.md }}>
        <Heading title="Needs and trades" />
        <Card style={{ gap: Space.sm }}>
          {need ? (
            <T style={{ fontSize: 15.5, lineHeight: 22 }}>
              Weakest spot at full strength: <T style={{ fontWeight: '700', fontSize: 15.5 }}>{need.spot.slot}</T>
              {need.spot.player ? ` (${need.spot.player.name})` : ''}, {f1(Math.abs(need.spot.gap))} points a game below the league
              average.
            </T>
          ) : (
            <T>Every spot is at or above the league average.</T>
          )}
          <Divider />
          <More label="Add players in ESPN ↗" onPress={() => openEspn(espnLinks.addPlayers())} />
          <More label="Needs and upgrades" onPress={() => router.push({ pathname: '/needs', params: { team: me.id! } })} />
          <More label="Trade calculator" onPress={() => router.push({ pathname: '/trade', params: { a: me.id! } })} />
        </Card>
      </View>

      {moves.length ? (
        <View style={{ gap: Space.md }}>
          <Heading title="Recent moves" />
          <Card style={{ gap: 0, paddingVertical: Space.xs }}>
            {moves.map((x, i) => (
              <View key={x.id} style={{ paddingVertical: 10, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: c.line, gap: 2 }}>
                <T kind="small" muted>
                  {new Date(x.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ·{' '}
                  {x.types.includes('trade') ? 'Trade' : x.types.includes('waiver') ? 'Waivers' : 'Free agent'}
                </T>
                <T style={{ fontSize: 15, lineHeight: 21 }}>
                  {x.moves
                    .filter((m) => m.team === team.espnId || (m as { to?: number }).to === team.espnId || x.types.includes('trade'))
                    .map((m) =>
                      m.action === 'add'
                        ? `Added ${m.name}`
                        : m.action === 'drop'
                          ? `Dropped ${m.name}`
                          : `${(m as { to?: number }).to === team.espnId ? 'Got' : 'Sent'} ${m.name}`,
                    )
                    .join(' · ')}
                </T>
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <More label={`${name}'s full history`} onPress={() => router.push({ pathname: '/manager/[id]', params: { id: me.id! } })} />
    </Page>
  );
}
