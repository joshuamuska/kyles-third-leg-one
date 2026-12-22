import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useSplit } from '@/components/game-hero';
import { usePlayoffs } from '@/components/playoffs';
import { PlayerPress } from '@/components/player-link';
import { Avatar, Card, Empty, Heading, Note, Page, T } from '@/components/ui';
import { f1, f2, gameColors, managerName, ord, rec } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { meetings } from '@/lib/next';
import { Space, useColors, useStripes } from '@/lib/theme';
import type { Season, Team } from '@/lib/types';

// A team's scores in finished games, oldest first.
const scoresOf = (season: Season, id: number) =>
  season.weeks
    .filter((w) => w.final)
    .flatMap((w) => w.matchups.flatMap((m) => [m.home, m.away]).flatMap((s) => (s && s.espnId === id && s.score > 0 ? [s.score] : [])));

// The three starters with the best average over the season (at least four starts).
function best(season: Season, id: number) {
  const by = new Map<number, { id: number; name: string; pos: string; pts: number; n: number }>();
  for (const w of season.weeks)
    if (w.final)
      for (const m of w.matchups)
        for (const s of [m.home, m.away])
          if (s?.espnId === id)
            for (const p of s.starters) {
              if (p.id == null) continue;
              const x = by.get(p.id) ?? { id: p.id, name: p.name, pos: p.pos, pts: 0, n: 0 };
              by.set(p.id, { ...x, pts: x.pts + p.pts, n: x.n + 1 });
            }
  return [...by.values()].filter((x) => x.n >= 4).sort((a, b) => b.pts / b.n - a.pts / a.n).slice(0, 3);
}

// A look ahead at a playoff game that hasn't started: opened from "Road to the title".
export default function Preview() {
  const { week, foe } = useLocalSearchParams<{ week: string; foe: string }>();
  const { season, managers } = useLeague();
  const me = useMe();
  const c = useColors();
  const stripe = useStripes();
  const po = usePlayoffs();
  const mine = season?.teams.find((t) => t.manager === me.id);
  const other = season?.teams.find((t) => String(t.espnId) === foe);
  const [ca, cb] = gameColors(managers, mine?.manager, other?.manager);
  const split = useSplit(ca, cb);
  if (!season || !mine || !other)
    return (
      <Page>
        <Empty title="No preview yet" />
      </Page>
    );

  const name = (t: Team) => managerName(managers, t.manager, t.owner);
  const rw = season.settings?.playoffRoundWeeks || 1;
  const round = Math.floor((Number(week) - season.regularSeasonWeeks - 1) / rw);
  const title = (po?.b.names[round] ?? 'Playoffs').replace(/finals$/, 'final');
  // Still a maybe until this week's game is won.
  const settled = po?.b.rounds[round]?.some((g) => [g.a, g.b].filter((e) => !!e && 'team' in e && [mine.espnId, other.espnId].includes(e.team.espnId)).length === 2);
  const past = meetings(season, mine.espnId, other.espnId);
  const S = [scoresOf(season, mine.espnId), scoresOf(season, other.espnId)];
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const rank = (t: Team) => 1 + season.teams.filter((o) => o.pf > t.pf).length;
  const rows: [string, [number, number], (v: number) => string][] = [
    ['Points a game', [avg(S[0]), avg(S[1])], f1],
    ['Last 3 games', [avg(S[0].slice(-3)), avg(S[1].slice(-3))], f1],
    ['Best week', [Math.max(0, ...S[0]), Math.max(0, ...S[1])], f1],
    ['Worst week', [Math.min(...S[0]), Math.min(...S[1])], f1],
  ];
  const tops = [best(season, mine.espnId), best(season, other.espnId)];

  const side = (t: Team, right: boolean) => (
    <View style={{ flex: 1, alignItems: right ? 'flex-end' : 'flex-start', gap: 4 }}>
      <Avatar id={t.manager} size={56} />
      <T style={{ fontWeight: '700', fontSize: 17 }}>{name(t)}</T>
      <T kind="display" style={{ fontSize: 32, lineHeight: 40 }}>
        {rec(t)}
      </T>
      <T kind="small" muted>
        {t.seed} seed · {ord(rank(t))} in points
      </T>
    </View>
  );

  return (
    <Page>
      <View style={[split, { padding: 18, gap: Space.md }]}>
        <T kind="kicker" muted>
          {title} · Week {week}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {side(mine, false)}
          <T kind="display" muted style={{ fontSize: 17, fontWeight: '600' }}>
            VS
          </T>
          {side(other, true)}
        </View>
      </View>
      {!settled ? <Note>If you win this week.</Note> : null}

      <View style={{ gap: Space.md }}>
        <Heading title="HOW YOU COMPARE" />
        <Card style={{ gap: 0, paddingVertical: 0 }}>
          {rows.map(([label, [a, b], show], i) => (
            <View key={label} style={[{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11 }, stripe(i)]}>
              <T kind="display" muted={a < b} style={{ width: 76, fontSize: 19, fontWeight: a >= b ? '700' : '500' }}>
                {show(a)}
              </T>
              <T kind="small" muted style={{ flex: 1, textAlign: 'center', fontWeight: '600' }}>
                {label}
              </T>
              <T kind="display" muted={b < a} style={{ width: 76, textAlign: 'right', fontSize: 19, fontWeight: b >= a ? '700' : '500' }}>
                {show(b)}
              </T>
            </View>
          ))}
        </Card>
      </View>

      <View style={{ gap: Space.md }}>
        <Heading title="THIS SEASON" />
        {past.length ? (
          <Card style={{ gap: 0, paddingVertical: 0 }}>
            {past.map(({ week: w, m }, i) => {
              const [us, them] = m.home.espnId === mine.espnId ? [m.home, m.away!] : [m.away!, m.home];
              return (
                <Pressable
                  key={m.key}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: m.key } })}
                  style={[{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingVertical: Space.md }, stripe(i)]}>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontWeight: '700' }}>{us.score >= them.score ? 'You won' : `${name(other)} won`}</T>
                    <T kind="small" muted>
                      Week {w}
                    </T>
                  </View>
                  <T kind="num">
                    {f2(us.score)} – {f2(them.score)}
                  </T>
                  <T muted>›</T>
                </Pressable>
              );
            })}
          </Card>
        ) : (
          <T muted>You haven’t played {name(other)} this season.</T>
        )}
      </View>

      <View style={{ gap: Space.md }}>
        <Heading title="TOP SCORERS" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[mine, other].map((t, k) => (
            <Card key={t.espnId} style={{ flex: 1, gap: 10, padding: 14, borderTopWidth: 5, borderTopColor: k ? cb : ca }}>
              <T style={{ fontWeight: '700' }}>{name(t)}</T>
              {tops[k].map((p) => (
                <PlayerPress key={p.id} id={p.id} name={p.name}>
                  <T numberOfLines={1} style={{ fontWeight: '600', fontSize: 14 }}>
                    {p.name}
                  </T>
                  <T kind="small" muted>
                    {p.pos} · <T kind="small" color={c.text}>{f1(p.pts / p.n)}</T> a game
                  </T>
                </PlayerPress>
              ))}
            </Card>
          ))}
        </View>
      </View>
    </Page>
  );
}
