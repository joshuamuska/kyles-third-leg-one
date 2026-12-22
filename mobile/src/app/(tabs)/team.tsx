import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { GameHero } from '@/components/game-hero';
import { openPlayer, PlayerName, PlayerPress } from '@/components/player-link';
import { SiteHeader } from '@/components/site-header';
import { Avatar, Button, Card, EspnButton, Heading, Kicker, Loading, More, Page, Pill, PlayerImage, Stat, T } from '@/components/ui';
import { f1, managerColor, managerName, ord, rec, slotName, slotRank } from '@/lib/format';
import { espnLinks, openEspn } from '@/lib/espn';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { analyzeLeague, AVAIL_LABEL, playsNow, teamNeeds, type Rated } from '@/lib/needs';
import { Space, useColors, useStripes } from '@/lib/theme';

// The signed-in manager's own page: this week, the lineup they actually set on ESPN (with start/sit
// suggestions), the whole roster, needs, and recent moves.

const LINEUP_SLOTS = ['QB', 'RB', 'WR', 'TE', 'RB/WR/TE', 'FLEX', 'D/ST', 'K'];
const eligibleFor = (slot: string) => (slot === 'RB/WR/TE' || slot === 'FLEX' ? ['RB', 'WR', 'TE'] : [slot]);

function PlayerRow({ p, slot, right, sub, i }: { p: Rated; slot?: string; right?: ReactNode; sub?: string; i: number }) {
  const c = useColors();
  const stripe = useStripes();
 const tags: [string, string][] = [];
  if (p.avail !== 'ok') tags.push([AVAIL_LABEL[p.avail].toUpperCase(), p.avail === 'questionable' ? c.champ : c.accent]);
  if (p.byeThisWeek) tags.push(['BYE', c.muted]);
  return (
    <PlayerPress
      id={p.id}
      name={p.name}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: Space.md,
        paddingVertical: 9,
        ...stripe(i),
      }}>
      {slot ? (
        <T kind="small" style={{ width: 44, textAlign: 'center', fontSize: 12, fontWeight: '700', backgroundColor: c.row, borderRadius: 6, paddingVertical: 5, overflow: 'hidden' }}>
          {slotName(slot).replace('D/ST', 'DEF')}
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
            {sub ? ` · ${sub}` : ''}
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
    </PlayerPress>
  );
}


export default function MyTeam() {
  const { season, managers, articles } = useLeague();
  const me = useMe();
  const c = useColors();
  const stripe = useStripes();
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
        <Heading big title="My team" lede="Sign in to see your team." />
        <Button label="Sign in" onPress={() => router.push('/settings')} />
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
    .filter((x) => x.moves.some((m) => m.team === team.espnId || m.to === team.espnId))
    .slice(0, 6);
  const name = managerName(managers, me.id, team.owner);
  // This week's points once he has any, otherwise his projection. No game this week: season average.
  const points = (p: Rated) => {
    const w = thisWeek.get(p.id);
    if (!w || !game) return {};
    const scored = w.pts !== 0 || game.final;
    return {
      sub: scored || !playsNow(p) ? undefined : `proj ${f1(w.proj)}`,
      right: (
        <T kind="display" muted={!scored} style={{ fontSize: 20, fontWeight: '600' }}>
          {scored ? f1(w.pts) : '–'}
        </T>
      ),
    };
  };

  return (
    <Page
      header={
        <SiteHeader
          active="team"
          title={team.name.trim()}
          left={<Avatar id={me.id} size={58} ring={managerColor(managers, me.id)} />}
          sub={`${name} · ${rec(team)}${team.seed ? ` · ${team.seed} seed` : ''} · ${team.pf.toLocaleString('en-US', { minimumFractionDigits: 2 })} pts`}
        />
      }
      footnote>
      {game && week ? (
        <View style={{ gap: Space.sm }}>
          <GameHero m={game} week={week.week} myId={me.id} label="Your game" />
          {!game.final ? (
            <T kind="small" muted style={{ textAlign: 'center' }}>
              {season.liveUpdated ? 'Live from ESPN as of ' : 'Scores from ESPN as of '}
              {new Date(season.liveUpdated ?? season.updated.replace(/\+00:00$/, 'Z')).toLocaleTimeString(undefined, {
                hour: 'numeric',
                minute: '2-digit',
              })}
            </T>
          ) : null}
        </View>
      ) : null}

      <View style={{ gap: Space.md }}>
        <Heading title="LINEUP" />
        <EspnButton kind="primary" label="Set lineup in ESPN" url={espnLinks.team(team.espnId, season.season)} />
        {swaps.length || stuck.length ? (
          <Card style={{ gap: Space.sm, borderColor: c.accent }}>
            <Kicker label="Lineup check" />
            {swaps.map((s) => (
              <T key={s.out.id} style={{ fontSize: 15, lineHeight: 21 }}>
                Start <PlayerName id={s.in.id}>{s.in.name}</PlayerName> over{' '}
                <PlayerName id={s.out.id} bold={false}>{s.out.name}</PlayerName> at {slotName(s.slot)}
                {playsNow(s.out) ? '' : ` (${s.out.byeThisWeek ? 'bye' : AVAIL_LABEL[s.out.avail].toLowerCase()})`}: ESPN projects about{' '}
                {f1(s.gain)} more points this week.
              </T>
            ))}
            {stuck.map((s) => (
              <T key={s.p.id} style={{ fontSize: 15, lineHeight: 21 }}>
                <PlayerName id={s.p.id}>{s.p.name}</PlayerName> ({slotName(s.slot)}) is{' '}
                {s.p.byeThisWeek ? 'on bye' : AVAIL_LABEL[s.p.avail].toLowerCase()} and nobody on your bench can fill in. Team needs has
                waiver options.
              </T>
            ))}
          </Card>
        ) : null}
        <Card style={{ gap: 0, paddingVertical: 0 }}>
          {starters.map((s, i) => (
            <PlayerRow key={s.p.id} p={s.p} slot={s.slot} i={i} {...points(s.p)} />
          ))}
        </Card>
      </View>

      <View style={{ gap: Space.md }}>
        <Heading title="BENCH" />
        {bench.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.lg }} contentContainerStyle={{ paddingHorizontal: Space.lg, gap: 10 }}>
            {bench.map(({ p }) => {
              const w = thisWeek.get(p.id);
              const tag = p.byeThisWeek ? 'BYE' : p.avail !== 'ok' ? AVAIL_LABEL[p.avail].toUpperCase() : '';
              return (
                <Card key={p.id} onPress={() => openPlayer(p.id)} style={{ width: 132, padding: Space.md, gap: 2, borderRadius: 14 }}>
                  <T kind="small" muted style={{ fontSize: 12, fontWeight: '700' }} numberOfLines={1}>
                    {p.pos}
                    {tag ? <T style={{ fontSize: 11, fontWeight: '700' }} color={c.live}> {tag}</T> : null}
                  </T>
                  <T numberOfLines={1} style={{ fontWeight: '600', fontSize: 14 }}>
                    {p.name}
                  </T>
                  <T kind="display" style={{ fontSize: 20, fontWeight: '600' }}>
                    {w && (w.pts !== 0 || game?.final) ? f1(w.pts) : '–'}
                  </T>
                </Card>
              );
            })}
          </ScrollView>
        ) : (
          <T muted>Nobody on the bench.</T>
        )}
        {ir.length ? (
          <>
            <Kicker label="Injured reserve" />
            <Card style={{ gap: 0, paddingVertical: 0 }}>
              {ir.map((s, i) => (
                <PlayerRow key={s.p.id} p={s.p} i={i} />
              ))}
            </Card>
          </>
        ) : null}
      </View>

      <Card style={{ flexDirection: 'row', gap: 14, padding: Space.lg }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}>
          <SymbolView name="arrow.up" size={18} weight="bold" tintColor={c.onInk} fallback={<T color={c.onInk}>↑</T>} />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <T kind="kicker">Upgrade finder</T>
          {need ? (
            <T>
              Weakest spot: <T style={{ fontWeight: '700' }}>{need.spot.slot}</T>
              {need.spot.player ? <> <PlayerName id={need.spot.player.id}>{need.spot.player.name}</PlayerName></> : ''}, {f1(Math.abs(need.spot.gap))} pts a game under league average.
            </T>
          ) : (
            <T>Every spot is at or above the league average.</T>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 8, marginTop: 2 }}>
            <More label="Upgrades" onPress={() => router.push({ pathname: '/needs', params: { team: me.id! } })} />
            <More label="Trade calculator" onPress={() => router.push({ pathname: '/trade', params: { a: me.id! } })} />
            <More label="Add players in ESPN" onPress={() => openEspn(espnLinks.addPlayers())} />
          </View>
        </View>
      </Card>

      <Card style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Stat value={rec(team)} label="Record" align="center" />
        <Stat value={team.seed ? ord(team.seed) : '–'} label="Seed" align="center" />
        <Stat value={ord(pfRank)} label="Points" align="center" />
        <Stat value={power ? `#${power.rank}` : '–'} label="Power" align="center" />
        <Stat value={`#${mine.totalRank}`} label="Roster" align="center" />
      </Card>

      {moves.length ? (
        <View style={{ gap: Space.md }}>
          <Heading title="RECENT MOVES" />
          <Card style={{ gap: 0, paddingVertical: 0 }}>
            {moves.map((x, i) => (
              <View key={x.id} style={{ paddingVertical: 10, ...stripe(i), gap: 2 }}>
                <T kind="small" muted>
                  {new Date(x.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ·{' '}
                  {x.types.includes('trade') ? 'Trade' : x.types.includes('waiver') ? 'Waivers' : 'Free agent'}
                </T>
                <T style={{ fontSize: 15, lineHeight: 21 }}>
                  {x.moves
                    .filter((m) => m.team === team.espnId || m.to === team.espnId || x.types.includes('trade'))
                    .map((m, j) => (
                      <T key={`${m.player}${m.action}`} style={{ fontSize: 15, lineHeight: 21 }}>
                        {j ? ' · ' : ''}
                        {m.action === 'add' ? 'Added' : m.action === 'drop' ? 'Dropped' : m.to === team.espnId ? 'Got' : 'Sent'}{' '}
                        <PlayerName id={m.player} bold={false}>{m.name}</PlayerName>
                      </T>
                    ))}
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
