import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { goSection } from '@/components/site-header';
import { TrophyPicture } from '@/components/trophy';
import { Avatar, Card, Heading, More, T } from '@/components/ui';
import { f2, managerName, ord, rec } from '@/lib/format';
import { useAllHistory } from '@/lib/history';
import { useLeague } from '@/lib/league';
import { Space, useColors, useStripes } from '@/lib/theme';
import type { HistoryRow, Season, Side } from '@/lib/types';

// Home between seasons: the champ, a countdown, the season's awards and the final standings.

// The NFL's first preseason game, the Hall of Fame Game. Add each year's date once it's announced.
const PRESEASON = ['2027-08-05'];

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const day = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

// The draft once ESPN has the next season's date, the preseason until then.
function nextUp(next: Season | null, now: Date): { title: string; what: string; date: Date } | null {
  const today = midnight(now);
  const draft = next?.settings?.draftDate ? new Date(next.settings.draftDate) : null;
  if (draft && midnight(draft) >= today) return { title: 'Countdown to the draft', what: 'Draft day', date: draft };
  const pre = PRESEASON.map(day).find((d) => d >= today);
  return pre ? { title: 'Countdown to preseason', what: 'Hall of Fame Game', date: pre } : null;
}

function Countdown() {
  const { nextSeason } = useLeague();
  const c = useColors();
  const now = new Date();
  const up = nextUp(nextSeason, now);
  if (!up) return null;
  const days = Math.round((midnight(up.date).getTime() - midnight(now).getTime()) / 864e5);
  return (
    <Card featured style={{ flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: Space.xl }}>
      <View style={{ alignItems: 'center' }}>
        <T kind="display" color={c.onTurf} style={{ fontSize: 40, fontVariant: ['tabular-nums'] }}>
          {days || 'Today'}
        </T>
        {days ? (
          <T kind="small" color={c.onTurfMuted} style={{ fontWeight: '600' }}>
            {days === 1 ? 'day' : 'days'}
          </T>
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T color={c.onTurf} style={{ fontSize: 17, fontWeight: '700' }}>
          {up.title}
        </T>
        <T kind="small" color={c.onTurfMuted}>
          {up.what}, {up.date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
        </T>
      </View>
    </Card>
  );
}

function Champ({ row }: { row: HistoryRow }) {
  const { managers } = useLeague();
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/manager/[id]', params: { id: row.id } })}
      style={({ pressed }) => ({ borderRadius: 22, borderWidth: 1.5, borderColor: c.goldLine, backgroundColor: '#EDB521', backgroundImage: 'linear-gradient(180deg, #F9D65C, #EDB521)', padding: Space.xl, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Avatar id={row.id} size={76} />
        <View style={{ marginTop: -8, marginRight: -8 }}>
          <TrophyPicture art="gold" width={118} />
        </View>
      </View>
      <T kind="display" color="#1A1300" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 40, marginTop: Space.sm }} accessibilityRole="header">
        {managerName(managers, row.id, row.id)} wins it all
      </T>
      <T color="#1A1300" style={{ fontWeight: '600' }}>
        {row.year} champion, {row.team}
      </T>
    </Pressable>
  );
}

type Award = { label: string; id: string | null; value: string; note?: string; go?: () => void };

function awards(season: Season, name: (id: string | null) => string): Award[] {
  const out: Award[] = [];
  const top = [...season.teams].sort((a, b) => b.w - a.w || b.pf - a.pf)[0];
  const points = [...season.teams].sort((a, b) => b.pf - a.pf)[0];
  if (top) out.push({ label: 'Best record', id: top.manager, value: rec(top) });
  if (points) out.push({ label: 'Most points', id: points.manager, value: points.pf.toLocaleString('en-US', { minimumFractionDigits: 2 }) });

  const games = season.weeks.flatMap((w) => w.matchups.filter((m) => m.final && m.away).map((m) => ({ w: w.week, m })));
  const open = (key: string) => () => router.push({ pathname: '/matchup/[key]', params: { key } });
  const high = games.flatMap(({ w, m }) => [m.home, m.away!].map((s) => ({ w, s, key: m.key }))).sort((a, b) => b.s.score - a.s.score)[0];
  if (high) out.push({ label: 'Highest week', id: high.s.manager, value: f2(high.s.score), note: `Week ${high.w}`, go: open(high.key) });
  const wide = games
    .map(({ w, m }) => {
      const [a, b]: Side[] = m.home.score >= m.away!.score ? [m.home, m.away!] : [m.away!, m.home];
      return { w, a, b, by: a.score - b.score, key: m.key };
    })
    .sort((x, y) => y.by - x.by)[0];
  if (wide) out.push({ label: 'Biggest blowout', id: wide.a.manager, value: f2(wide.by), note: `Week ${wide.w}, beat ${name(wide.b.manager)}`, go: open(wide.key) });

  // The draft recap's top value pick.
  const pick = season.draft?.picks.find((p) => p.overall === season.draft?.values?.[0]);
  if (pick) out.push({ label: 'Best draft pick', id: pick.manager, value: pick.posFinish ? `${pick.pos}${pick.posFinish}` : ord(pick.overall), note: `${pick.player}, round ${pick.round}`, go: () => router.push('/draft') });
  return out;
}

export function OffseasonHome() {
  const { managers, season } = useLeague();
  const c = useColors();
  const stripe = useStripes();
  const all = useAllHistory();
  if (!season || !all.length) return null;
  // The newest finished season. (The test preview shows last year's until this one is over.)
  const year = Math.max(...all.map((r) => r.year));
  const rows = all.filter((r) => r.year === year).sort((a, b) => a.place - b.place);
  const name = (id: string | null) => managerName(managers, id);

  return (
    <>
      <Champ row={rows[0]} />
      <Countdown />
      <View style={{ gap: Space.md }}>
        <Heading title="Season awards" />
        <Card style={{ gap: 0, paddingVertical: 0 }}>
          {awards(season, name).map((a, i) => (
            <Pressable
              key={a.label}
              accessibilityRole="button"
              onPress={a.go ?? (() => a.id && router.push({ pathname: '/manager/[id]', params: { id: a.id } }))}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: Space.md, ...stripe(i), opacity: pressed ? 0.6 : 1 })}>
              <Avatar id={a.id} size={40} />
              <View style={{ flex: 1 }}>
                <T kind="small" muted>
                  {a.label}
                </T>
                <T style={{ fontSize: 17, fontWeight: '700' }}>{name(a.id)}</T>
                {a.note ? (
                  <T kind="small" muted>
                    {a.note}
                  </T>
                ) : null}
              </View>
              <T kind="display" style={{ fontSize: 24, fontVariant: ['tabular-nums'] }}>
                {a.value}
              </T>
            </Pressable>
          ))}
        </Card>
      </View>

      <View style={{ gap: Space.md }}>
        <Heading title="Final standings" action={<More label={String(year)} color={c.muted} onPress={() => goSection(`/seasons?year=${year}`)} />} />
        <Card style={{ gap: 0, paddingVertical: 0 }}>
          {rows.map((r, i) => (
            <Pressable
              key={r.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/manager/[id]', params: { id: r.id } })}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: 9, ...stripe(i), opacity: pressed ? 0.6 : 1 })}>
              <T style={{ width: 22, fontWeight: '700' }} color={r.place <= 3 ? c.champ : c.muted}>
                {r.place}
              </T>
              <Avatar id={r.id} size={32} />
              <T style={{ flex: 1, fontWeight: '700' }}>{name(r.id)}</T>
              <T style={{ fontVariant: ['tabular-nums'] }}>
                {r.w}-{r.l}
              </T>
            </Pressable>
          ))}
        </Card>
      </View>
    </>
  );
}
