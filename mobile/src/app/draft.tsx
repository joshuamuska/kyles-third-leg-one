import { useState } from 'react';
import { View } from 'react-native';

import { PlayerName, PlayerPress } from '@/components/player-link';
import { Avatar, Card, Chips, Empty, Heading, HowItWorks, Kicker, Loading, Page, PlayerImage, Segments, T } from '@/components/ui';
import { f1, managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { Space, useColors, useStripes } from '@/lib/theme';
import type { DraftPick } from '@/lib/types';

// The draft, looked back on: report cards (points from drafted players), the best values and
// biggest busts by where each player went at his position vs. where he ranks now, and the board.

function PickRow({ p, i, showTeam = true }: { p: DraftPick; i: number; showTeam?: boolean }) {
  const { managers } = useLeague();
 const stripe = useStripes();
 const moved = p.posDraft && p.posFinish ? `${p.pos}${p.posDraft} → ${p.pos}${p.posFinish}` : p.pos;
  return (
    <PlayerPress id={p.playerId} name={p.player} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: 9, ...stripe(i) }}>
      <T kind="small" muted style={{ width: 42 }}>
        {p.round}.{String(p.pick).padStart(2, '0')}
      </T>
      <PlayerImage p={{ id: p.playerId, pos: p.pos, nfl: p.nfl }} size={30} />
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: '600' }} numberOfLines={1}>
          {p.player}
        </T>
        <T kind="small" muted numberOfLines={1}>
          {moved}
          {showTeam ? ` · ${managerName(managers, p.manager, '')}` : ''}
          {p.keeper ? ' · keeper' : ''}
          {!p.kept ? ' · gone' : ''}
        </T>
      </View>
      <T kind="num" style={{ fontSize: 15 }}>
        {f1(p.pts)}
      </T>
    </PlayerPress>
  );
}

export default function DraftScreen() {
  const { season, managers } = useLeague();
  const me = useMe();
  const c = useColors();
  const [view, setView] = useState<'cards' | 'board'>('cards');
  const [round, setRound] = useState(1);
  const [open, setOpen] = useState<number | null>(null);

  if (!season) {
    return (
      <Page>
        <Loading />
      </Page>
    );
  }
  const d = season.draft;
  if (!d?.picks.length) {
    return (
      <Page>
        <Empty title="No draft yet" />
      </Page>
    );
  }
  const byOverall = new Map(d.picks.map((p) => [p.overall, p]));
  const teams = [...d.teams].sort((a, b) => a.rank - b.rank);

  return (
    <Page footnote={false}>
      <Heading
        big
        kicker={`${season.season} draft`}
        title="Draft recap"

      />
      <Segments
        options={[
          { key: 'cards', label: 'Report cards' },
          { key: 'board', label: 'Draft board' },
        ]}
        value={view}
        onChange={setView}
      />

      {view === 'cards' ? (
        <>
          <View style={{ gap: Space.md }}>
            {teams.map((t) => {
              const best = byOverall.get(t.best);
              const worst = byOverall.get(t.worst);
              const blurb = d.roasts?.[String(t.espnId)];
              const expanded = open === t.espnId;
              const mine = t.manager === me.id;
              return (
                <Card key={t.espnId} onPress={() => setOpen(expanded ? null : t.espnId)} style={{ gap: Space.sm, borderColor: mine ? c.ink : c.edge, borderWidth: mine ? 2 : 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
                    <T kind="num" muted style={{ width: 20 }}>
                      {t.rank}
                    </T>
                    <Avatar id={t.manager} size={40} />
                    <View style={{ flex: 1 }}>
                      <T style={{ fontWeight: '700', fontSize: 17 }}>{managerName(managers, t.manager, '')}</T>
                      <T kind="small" muted>
                        {f1(t.total)} points from the draft
                      </T>
                    </View>
                    <T kind="display" style={{ fontSize: 34, lineHeight: 36 }} color={t.grade.startsWith('A') ? c.up : t.grade.startsWith('D') || t.grade.startsWith('F') ? c.down : undefined}>
                      {t.grade}
                    </T>
                  </View>
                  {blurb ? <T style={{ fontSize: 15, lineHeight: 21 }}>{blurb}</T> : null}
                  {best ? (
                    <T kind="small" muted>
                      Best pick: <PlayerName small id={best.playerId}>{best.player}</PlayerName> ({best.round}.{String(best.pick).padStart(2, '0')}) · Worst:{' '}
                      {worst ? <PlayerName small id={worst.playerId}>{worst.player}</PlayerName> : '–'}
                    </T>
                  ) : null}
                  {t.keepers?.length ? (
                    <T kind="small" muted>
                      Keepers:{' '}
                      {t.keepers
                        .map((n) => byOverall.get(n))
                        .filter(Boolean)
                        .map((k, j) => (
                          <T kind="small" muted key={k!.overall}>
                            {j ? ', ' : ''}
                            <PlayerName small id={k!.playerId}>{k!.player}</PlayerName> ({k!.pos}
                            {k!.posFinish ?? ''})
                          </T>
                        ))}
                    </T>
                  ) : null}
                  {expanded ? (
                    <View>
                      {d.picks
                        .filter((p) => p.espnId === t.espnId)
                        .map((p, i) => (
                          <PickRow key={p.overall} p={p} i={i} showTeam={false} />
                        ))}
                    </View>
                  ) : (
                    <T kind="small" style={{ fontWeight: '700' }}>
                      Every pick ›
                    </T>
                  )}
                </Card>
              );
            })}
          </View>

          <View style={{ gap: Space.md }}>
            <Heading title="Best values" />
            <Card style={{ gap: 0, paddingVertical: 0 }}>
              {d.values.map((n) => byOverall.get(n)).filter(Boolean).map((p, i) => <PickRow key={p!.overall} p={p!} i={i} />)}
            </Card>
          </View>
          <View style={{ gap: Space.md }}>
            <Heading title="Biggest busts" />
            <Card style={{ gap: 0, paddingVertical: 0 }}>
              {d.busts.map((n) => byOverall.get(n)).filter(Boolean).map((p, i) => <PickRow key={p!.overall} p={p!} i={i} />)}
            </Card>
          </View>
          <HowItWorks>
            Grades count the points every drafted player and keeper has scored, against the league average. Values and busts compare
            where a player went at his position with where he ranks now. Keepers count toward grades but not values or busts.
          </HowItWorks>
        </>
      ) : (
        <View style={{ gap: Space.md }}>
          <Kicker label="Round" />
          <Chips round options={Array.from({ length: d.rounds }, (_, i) => ({ key: i + 1, label: String(i + 1) }))} value={round} onChange={setRound} />
          <Card style={{ gap: 0, paddingVertical: 0 }}>
            {d.picks
              .filter((p) => p.round === round)
              .map((p, i) => (
                <PickRow key={p.overall} p={p} i={i} />
              ))}
          </Card>
          <T kind="small" muted>
            Season points. “Gone” = no longer on the team.
          </T>
        </View>
      )}
    </Page>
  );
}
