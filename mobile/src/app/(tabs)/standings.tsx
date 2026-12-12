import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Card, Loading, Page, Segments, T } from '@/components/ui';
import { f1, f2, managerName, rec, standingsSort } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { Space, useColors } from '@/lib/theme';

type Tab = 'standings' | 'power';

export default function Standings() {
  const { season, articles, managers } = useLeague();
  const me = useMe();
  const c = useColors();
  const [tab, setTab] = useState<Tab>('standings');

  if (!season) {
    return (
      <Page title="Standings">
        <Loading />
      </Page>
    );
  }

  const teams = [...season.teams].sort(standingsSort);
  const power = articles?.weeks.at(-1);
  const openManager = (id: string | null) => id && router.push({ pathname: '/manager/[id]', params: { id } });
  const line = (i: number) => (i ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line } : null);

  return (
    <Page kicker={`${season.season} season`} title="Standings">
      <Segments
        options={[
          { key: 'standings', label: 'Standings' },
          { key: 'power', label: 'Power rankings' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'standings' ? (
        <Card style={{ paddingVertical: Space.sm, gap: 0 }}>
          <View style={{ flexDirection: 'row', paddingVertical: Space.sm }}>
            <T kind="kicker" muted style={{ flex: 1 }}>
              Team
            </T>
            <T kind="kicker" muted style={{ width: 56, textAlign: 'right' }}>
              W-L
            </T>
            <T kind="kicker" muted style={{ width: 78, textAlign: 'right' }}>
              PF
            </T>
          </View>
          {teams.map((t, i) => {
            const inPlayoffs = t.seed > 0 && t.seed <= season.playoffTeams;
            const cut = i === season.playoffTeams;
            return (
              <Pressable
                key={t.espnId}
                onPress={() => openManager(t.manager)}
                style={[
                  { flexDirection: 'row', alignItems: 'center', paddingVertical: Space.md, gap: Space.md },
                  line(i),
                  cut && { borderTopWidth: 2, borderTopColor: c.accent },
                  t.manager === me.id && { backgroundColor: c.row, marginHorizontal: -Space.lg, paddingHorizontal: Space.lg },
                ]}>
                <T kind="num" muted style={{ width: 26 }}>
                  {t.seed || i + 1}
                </T>
                <Avatar id={t.manager} size={30} />
                <View style={{ flex: 1 }}>
                  <T kind="h3" numberOfLines={1}>
                    {managerName(managers, t.manager, t.owner)}
                  </T>
                  <T kind="small" muted numberOfLines={1}>
                    {t.name.trim()}
                  </T>
                </View>
                <T kind="num" style={{ width: 56, textAlign: 'right' }} color={inPlayoffs ? c.text : c.muted}>
                  {rec(t)}
                </T>
                <T kind="num" muted style={{ width: 78, textAlign: 'right', fontWeight: '500' }}>
                  {f2(t.pf)}
                </T>
              </Pressable>
            );
          })}
          <T kind="small" muted style={{ paddingTop: Space.sm }}>
            Top {season.playoffTeams} make the playoffs (red line). Tap a team for the manager page.
          </T>
        </Card>
      ) : power ? (
        <View style={{ gap: Space.md }}>
          <T kind="small" muted>
            After week {power.week}. 40% all-play record, 35% points per week, 25% the last three weeks.
          </T>
          {power.rankings.map((r) => {
            const move = r.prev ? r.prev - r.rank : 0;
            return (
              <Card key={r.espnId} onPress={() => openManager(r.manager)}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
                  <T kind="h2" style={{ width: 30 }}>
                    {r.rank}
                  </T>
                  <Avatar id={r.manager} size={34} />
                  <View style={{ flex: 1 }}>
                    <T kind="h3">{managerName(managers, r.manager, r.name)}</T>
                    <T kind="small" muted>
                      {rec(r)} · {f1(r.ppg)} ppg · all-play {r.allPlay[0]}-{r.allPlay[1]}
                    </T>
                  </View>
                  <T kind="small" color={move > 0 ? c.up : move < 0 ? c.down : c.muted} style={{ fontWeight: '700' }}>
                    {move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : '–'}
                  </T>
                </View>
                {power.roasts?.[String(r.espnId)] ? <T kind="small">{power.roasts[String(r.espnId)]}</T> : null}
              </Card>
            );
          })}
        </View>
      ) : (
        <Card>
          <T muted>Power rankings start after week 1.</T>
        </Card>
      )}
    </Page>
  );
}
