import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Card, Empty, Page, Pill, Section, T, YardLines } from '@/components/ui';
import { f1, f2, managerName, ord, rec } from '@/lib/format';
import { useAllHistory } from '@/lib/history';
import { useLeague } from '@/lib/league';
import { Radius, Space, useColors } from '@/lib/theme';

// A row of big numbers with small labels under them.
function Stats({ items }: { items: [string, string][] }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {items.map(([label, value], i) => (
        <View
          key={label}
          style={{
            width: '50%',
            paddingVertical: Space.md,
            paddingHorizontal: Space.sm,
            gap: 2,
            borderLeftWidth: i % 2 ? StyleSheet.hairlineWidth : 0,
            borderTopWidth: i > 1 ? StyleSheet.hairlineWidth : 0,
            borderColor: c.line,
            alignItems: 'center',
          }}>
          <T kind="h2">{value}</T>
          <T kind="small" muted>
            {label}
          </T>
        </View>
      ))}
    </View>
  );
}

export default function ManagerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { managers, season } = useLeague();
  const c = useColors();
  const all = useAllHistory();
  const m = managers[id];

  if (!m) {
    return (
      <Page>
        <Empty title="Manager not found" />
      </Page>
    );
  }

  const rows = all.filter((r) => r.id === id).sort((a, b) => b.year - a.year);
  const titles = rows.filter((r) => r.place === 1).length;
  const playoffs = rows.filter((r) => r.po).length;
  const live = season && !season.seasonOver ? season.teams.find((t) => t.manager === id) : undefined;
  const w = rows.reduce((s, r) => s + r.w, 0) + (live?.w ?? 0);
  const l = rows.reduce((s, r) => s + r.l, 0) + (live?.l ?? 0);
  const best = rows.length ? Math.min(...rows.map((r) => r.place)) : 0;

  // This season's games, newest first.
  const games =
    season?.weeks
      .flatMap((wk) =>
        wk.matchups
          .filter((x) => x.home.manager === id || x.away?.manager === id)
          .map((x) => ({
            wk,
            x,
            mine: x.home.manager === id ? x.home : x.away!,
            opp: x.home.manager === id ? x.away : x.home,
          })),
      )
      .reverse() ?? [];
  const played = games.filter((g) => g.x.final);
  // Regular season only, like the record and points rank beside it.
  const regular = played.filter((g) => !g.x.playoff);
  const ppg = regular.length ? regular.reduce((s, g) => s + g.mine.score, 0) / regular.length : 0;
  const pfRank = live ? [...season!.teams].sort((a, b) => b.pf - a.pf).indexOf(live) + 1 : 0;

  return (
    <Page contentStyle={{ gap: Space.xl }}>
      <Stack.Screen options={{ title: m.name }} />

      {/* Hero: the site's navy turf with yard lines and a red rule */}
      <View style={{ borderRadius: Radius.lg, overflow: 'hidden', backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }}>
        <View
          style={{
            height: 92,
            backgroundColor: c.turf,
            backgroundImage: `linear-gradient(180deg, ${c.turf}, ${c.turfDeep})`,
            borderBottomWidth: 3,
            borderBottomColor: c.accent,
            overflow: 'hidden',
          }}>
          <YardLines />
        </View>
        <View style={{ alignItems: 'center', marginTop: -52, paddingHorizontal: Space.lg, paddingBottom: Space.xl, gap: Space.sm }}>
          <View style={{ borderRadius: 60, borderWidth: 4, borderColor: c.surface, backgroundColor: c.surface }}>
            <Avatar id={id} size={100} />
          </View>
          <T kind="title" style={{ textAlign: 'center', fontSize: 40, lineHeight: 40 }}>
            {m.full || m.name}
          </T>
          <View style={{ flexDirection: 'row', gap: Space.sm }}>
            {m.role ? <Pill label={m.role.toUpperCase()} color={c.accent} /> : null}
            {m.status === 'former' ? <Pill label={(m.left || 'Former manager').toUpperCase()} color={c.muted} /> : null}
          </View>
          {live ? (
            <T muted style={{ textAlign: 'center' }}>
              {live.name.trim()}
            </T>
          ) : null}
        </View>
      </View>

      {live ? (
        <Section title={`${season!.season} season`}>
          <Card style={{ padding: Space.sm }}>
            <Stats
              items={[
                ['Record', rec(live)],
                ['Seed', live.seed ? ord(live.seed) : '–'],
                ['Points per game', regular.length ? f1(ppg) : '–'],
                ['Points rank', pfRank ? ord(pfRank) : '–'],
              ]}
            />
          </Card>
        </Section>
      ) : null}

      {live ? (
        <Card onPress={() => router.push({ pathname: '/needs', params: { team: id } })} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T style={{ fontWeight: '700' }}>Team needs and upgrades</T>
            <T kind="small" muted>
              Weakest spots, waiver pickups and trade ideas
            </T>
          </View>
          <T muted>›</T>
        </Card>
      ) : null}
      {live ? (
        <Card onPress={() => router.push({ pathname: '/trade', params: { b: id } })} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T style={{ fontWeight: '700' }}>Trade calculator</T>
            <T kind="small" muted>
              Test a trade with {m.name}
            </T>
          </View>
          <T muted>›</T>
        </Card>
      ) : null}

      <Section title="Career">
        <Card style={{ padding: Space.sm }}>
          <Stats
            items={[
              [titles === 1 ? 'Title' : 'Titles', String(titles)],
              ['Playoff trips', String(playoffs)],
              ['Career W-L', `${w}-${l}`],
              ['Best finish', best ? ord(best) : '–'],
            ]}
          />
        </Card>
      </Section>

      {m.bio ? (
        <Section title="Scouting report">
          <Card style={{ padding: Space.xl }}>
            <T style={{ fontSize: 17, lineHeight: 27 }}>{m.bio}</T>
          </Card>
        </Section>
      ) : null}

      {live && games.length ? (
        <Section title={`${season!.season} games`}>
          <Card style={{ gap: 0, paddingVertical: Space.xs }}>
            {games.map(({ wk, x, mine, opp }, i) => {
              const result = !x.final ? '' : !opp ? 'BYE' : mine.score > opp.score ? 'W' : mine.score < opp.score ? 'L' : 'T';
              const tone = result === 'W' ? c.up : result === 'L' ? c.down : c.muted;
              return (
                <Pressable
                  key={x.key}
                  onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: x.key } })}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Space.md,
                    paddingVertical: Space.md + 2,
                    borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
                    borderTopColor: c.line,
                    opacity: pressed ? 0.6 : 1,
                  })}>
                  <View style={{ width: 34, alignItems: 'center', gap: 2 }}>
                    <T kind="h3" color={tone}>
                      {result || '…'}
                    </T>
                    <T muted style={{ fontSize: 11 }}>
                      Wk {wk.week}
                    </T>
                  </View>
                  <Avatar id={opp?.manager} size={32} />
                  <View style={{ flex: 1 }}>
                    <T kind="h3" style={{ fontSize: 16 }} numberOfLines={1}>
                      {opp ? `vs ${managerName(managers, opp.manager, opp.name)}` : 'Bye week'}
                    </T>
                    {opp ? (
                      <T kind="small" muted numberOfLines={1}>
                        {opp.name.trim()}
                      </T>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T kind="num" style={{ fontSize: 16 }}>
                      {f2(mine.score)}
                    </T>
                    {opp ? (
                      <T kind="small" muted style={{ fontVariant: ['tabular-nums'] }}>
                        {f2(opp.score)}
                      </T>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </Card>
        </Section>
      ) : null}

      {rows.length ? (
        <Section title="Season by season">
          <Card style={{ gap: 0, paddingVertical: Space.xs }}>
            {rows.map((r, i) => (
              <View
                key={r.year}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: Space.md,
                  paddingVertical: Space.md + 2,
                  borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
                  borderTopColor: c.line,
                }}>
                <T kind="num" muted style={{ width: 48 }}>
                  {r.year}
                </T>
                <View style={{ flex: 1 }}>
                  <T kind="h3" style={{ fontSize: 16 }} numberOfLines={1}>
                    {r.team}
                  </T>
                  <T kind="small" muted>
                    {r.w}-{r.l}
                    {r.po ? ' · Playoffs' : ''}
                  </T>
                </View>
                <Pill label={ord(r.place).toUpperCase()} color={r.place === 1 ? c.champ : r.po ? c.turf : c.muted} />
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
    </Page>
  );
}
