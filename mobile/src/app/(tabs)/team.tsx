import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { GameHero } from '@/components/game-hero';
import { PlayerName, PlayerPress } from '@/components/player-link';
import { SeasonReview } from '@/components/season-review';
import { SiteHeader } from '@/components/site-header';
import { Avatar, Button, Card, EspnButton, Heading, LinkRow, Loading, More, Page, Pill, PlayerImage, Stat, T } from '@/components/ui';
import { f1, managerColor, managerName, ord, rec, slotName, slotRank } from '@/lib/format';
import { espnLinks, openEspn } from '@/lib/espn';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { analyzeLeague, AVAIL_LABEL, playsNow, teamNeeds, type Rated } from '@/lib/needs';
import { Radius, Space, useColors, useStripes } from '@/lib/theme';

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
            {!slot || slot === 'FLEX' || slot === 'RB/WR/TE' ? `${p.pos} · ` : ''}
            {p.nfl}
            {sub ? ` · ${sub}` : ''}
          </T>
          {tags.map(([t, col]) => (
            <Pill key={t} label={t} color={col} style={{ fontSize: 11 }} />
          ))}
        </View>
      </View>
      {right ?? (
        <View style={{ alignItems: 'flex-end' }}>
          <T kind="num" style={{ fontSize: 15 }}>
            {f1(p.q)}
          </T>
          <T muted style={{ fontSize: 11 }}>
            per game
          </T>
        </View>
      )}
    </PlayerPress>
  );
}


export default function MyTeam() {
  const { season, managers, articles, setViewYear } = useLeague();
  const me = useMe();
  const c = useColors();
  const stripe = useStripes();
  const [allMoves, setAllMoves] = useState(false);
  useFocusEffect(useCallback(() => setViewYear(null), [setViewYear])); // back from an old season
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
        <Button label="Sign in" onPress={() => router.push('/settings')} />
      </Page>
    );
  }

  if (season.seasonOver) {
    const t = mine.team;
    return (
      <Page
        header={
          <SiteHeader
            active="team"
            title={t.name.trim()}
            left={<Avatar id={me.id} size={58} ring={managerColor(managers, me.id, c)} />}
            sub={managerName(managers, me.id, t.owner)}
          />
        }>
        <SeasonReview season={season} id={me.id} />
        <Card style={{ gap: 0, paddingVertical: 0 }}>
          <LinkRow i={0} label="Full history" onPress={() => router.push({ pathname: '/manager/[id]', params: { id: me.id! } })} />
          <LinkRow i={1} label="Upgrade finder" onPress={() => router.push({ pathname: '/needs', params: { team: me.id! } })} />
          <LinkRow i={2} label="Trade calculator" onPress={() => router.push({ pathname: '/trade', params: { a: me.id! } })} />
        </Card>
      </Page>
    );
  }

  const team = mine.team;
  const lineupUrl = espnLinks.team(team.espnId, season.season);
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
  // Best score this week first (season average before anyone has played), injured reserve last.
  const scored = (p: Rated) => thisWeek.get(p.id)?.pts ?? 0;
  const benchRows = [...[...bench].sort((a, b) => scored(b.p) - scored(a.p)), ...ir];
  // Starters in the ESPN lineup who can't play and that no bench swap covers.
  const swapped = new Set(swaps.map((x) => x.out.id));
  const stuck = game && !game.final ? starters.filter((x) => !playsNow(x.p) && !locked(x.p) && !swapped.has(x.p.id)) : [];
  const power = articles?.weeks.at(-1)?.rankings.find((r) => r.espnId === team.espnId);
  const pfRank = [...season.teams].sort((a, b) => b.pf - a.pf).indexOf(team) + 1;
  const need = teamNeeds(league, team.espnId, 1)[0];
  const moves = (season.transactions ?? [])
    .filter((x) => x.moves.some((m) => m.team === team.espnId || m.to === team.espnId))
    .slice(0, allMoves ? undefined : 3);
  const name = managerName(managers, me.id, team.owner);
  // This week's points once he has any, otherwise his projection. No game this week: season average.
  const points = (p: Rated) => {
    const w = thisWeek.get(p.id);
    if (!w || !game) return {};
    const scored = w.pts !== 0 || game.final;
    return {
      sub: scored || !playsNow(p) ? undefined : `proj ${f1(w.proj)}`,
      right: (
        <T kind="num" muted={!scored} style={{ fontSize: 17 }}>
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
          left={<Avatar id={me.id} size={58} ring={managerColor(managers, me.id, c)} />}
          sub={`${name} · ${rec(team)}${team.seed ? ` · ${team.seed} seed` : ''} · ${team.pf.toLocaleString('en-US', { minimumFractionDigits: 2 })} pts`}
        />
      }>
      {game && week ? (
        <View style={{ gap: Space.sm }}>
          <GameHero m={game} week={week.week} myId={me.id} label="Your game" />
          {!game.final ? (
            <T kind="small" muted style={{ textAlign: 'center' }}>
              Updated{' '}
              {new Date(season.liveUpdated ?? season.updated.replace(/\+00:00$/, 'Z')).toLocaleTimeString(undefined, {
                hour: 'numeric',
                minute: '2-digit',
              })}
            </T>
          ) : null}
        </View>
      ) : null}

      {swaps.length || stuck.length ? (
        <Card style={{ gap: Space.sm, borderColor: c.live }}>
          <T color={c.live} style={{ fontWeight: '700' }} accessibilityRole="header">
            Fix your lineup
          </T>
          {swaps.map((s) => (
            <T key={s.out.id} style={{ fontSize: 15, lineHeight: 21 }}>
              Start <PlayerName id={s.in.id}>{s.in.name}</PlayerName> over{' '}
              <PlayerName id={s.out.id} bold={false}>{s.out.name}</PlayerName> at {slotName(s.slot)}
              {playsNow(s.out) ? '' : ` (${s.out.byeThisWeek ? 'bye' : AVAIL_LABEL[s.out.avail].toLowerCase()})`}: +{f1(s.gain)} projected
            </T>
          ))}
          {stuck.map((s) => (
            <T key={s.p.id} style={{ fontSize: 15, lineHeight: 21 }}>
              <PlayerName id={s.p.id}>{s.p.name}</PlayerName> ({slotName(s.slot)}) is{' '}
              {s.p.byeThisWeek ? 'on bye' : AVAIL_LABEL[s.p.avail].toLowerCase()}. Nobody on your bench fits.
            </T>
          ))}
          <EspnButton kind="primary" label="Set lineup in ESPN" url={lineupUrl} />
        </Card>
      ) : null}

      <Card style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Stat value={rec(team)} label="Record" align="center" />
        <Stat value={team.seed ? ord(team.seed) : '–'} label="Seed" align="center" />
        <Stat value={ord(pfRank)} label="Points" align="center" />
        <Stat value={power ? `#${power.rank}` : '–'} label="Power" align="center" />
        <Stat value={`#${mine.totalRank}`} label="Roster" align="center" />
      </Card>

      <View style={{ gap: Space.md }}>
        <Heading title="Lineup" action={season.seasonOver ? null : <More label="Set in ESPN" color={c.muted} onPress={() => openEspn(lineupUrl)} />} />
        <Card style={{ gap: 0, paddingVertical: 0 }}>
          {starters.map((s, i) => (
            <PlayerRow key={s.p.id} p={s.p} slot={s.slot} i={i} {...points(s.p)} />
          ))}
        </Card>
      </View>

      <View style={{ gap: Space.md }}>
        <Heading title="Bench" />
        {benchRows.length ? (
          <Card style={{ gap: 0, paddingVertical: 0 }}>
            {benchRows.map(({ slot, p }, i) => (
              <PlayerRow key={p.id} p={p} slot={slot === 'IR' ? 'IR' : p.pos} i={i} {...points(p)} />
            ))}
          </Card>
        ) : (
          <T muted>Empty</T>
        )}
      </View>

      <View style={{ gap: Space.md }}>
        <Heading title="Upgrade finder" />
        <Card style={{ gap: Space.md }}>
          {need ? (
            <T>
              Weakest spot: <T style={{ fontWeight: '700' }}>{need.spot.slot}</T>
              {need.spot.player ? <> <PlayerName id={need.spot.player.id}>{need.spot.player.name}</PlayerName></> : ''}, {f1(Math.abs(need.spot.gap))} a game below average
            </T>
          ) : (
            <T>No weak spots</T>
          )}
          <View style={{ flexDirection: 'row', gap: Space.sm }}>
            {(
              [
                ['Upgrades', () => router.push({ pathname: '/needs', params: { team: me.id! } })],
                ['Trades', () => router.push({ pathname: '/trade', params: { a: me.id! } })],
                ['Add players', () => openEspn(espnLinks.addPlayers())],
              ] as const
            ).map(([label, go]) => (
              <Pressable
                key={label}
                accessibilityRole="button"
                onPress={go}
                style={({ pressed }) => ({ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, backgroundColor: c.row, opacity: pressed ? 0.6 : 1 })}>
                <T numberOfLines={1} style={{ fontWeight: '700' }}>
                  {label}
                </T>
              </Pressable>
            ))}
          </View>
        </Card>
      </View>

      {moves.length ? (
        <View style={{ gap: Space.md }}>
          <Heading title="Recent moves" action={<More label={allMoves ? 'Less' : 'All'} color={c.muted} onPress={() => setAllMoves(!allMoves)} />} />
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
