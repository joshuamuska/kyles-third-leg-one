import { View } from 'react-native';

import { PlayerPress } from '@/components/player-link';
import { Avatar, Card, PlayerImage, T } from '@/components/ui';
import { bestLineup } from '@/lib/analytics';
import { f2, managerName, slotName, slotRank, statusLabel } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Space, useColors, useStripes } from '@/lib/theme';
import type { Matchup, Player, Side } from '@/lib/types';

// Both lineups side by side, slot by slot, and each bench. Used by the matchup page and the
// expandable "Lineups" on This season.
// "Christian McCaffrey" -> "C. McCaffrey" so two lineups fit side by side. D/STs use the team code.
const short = (p: Player) => {
  if (p.pos === 'D/ST') return p.nfl && p.nfl !== 'FA' ? `${p.nfl} D/ST` : p.name;
  const parts = p.name.split(' ');
  const last = parts.slice(1).join(' ');
  return parts.length > 1 ? (last.length > 11 ? last : `${parts[0][0]}. ${last}`) : p.name;
};

const byslot = (ps: Player[]) => [...ps].sort((a, b) => slotRank(a.slot) - slotRank(b.slot));

function PlayerCell({ p, align, best }: { p?: Player; align: 'left' | 'right'; best: boolean }) {
  if (!p) return <View style={{ flex: 1 }} />;
  const right = align === 'right';
  const tag = statusLabel(p.status ?? p.tag);
  return (
    <PlayerPress id={p.id} name={p.name} style={{ flex: 1, flexDirection: right ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ flex: 1, alignItems: right ? 'flex-end' : 'flex-start' }}>
        <T kind="small" numberOfLines={1} style={{ fontWeight: '600', fontSize: 13 }}>
          {short(p)}
        </T>
        <T kind="small" muted numberOfLines={1} style={{ fontSize: 11 }}>
          {/^FLEX/.test(slotName(p.slot)) ? `${p.pos} · ` : ''}
          {p.nfl}
          {tag ? ` · ${tag}` : ''}
        </T>
      </View>
      <View style={{ alignItems: right ? 'flex-start' : 'flex-end', minWidth: 38 }}>
        <T kind="num" style={{ fontSize: 15, fontWeight: best ? '800' : '500' }}>
          {f2(p.pts)}
        </T>
        <T muted style={{ fontSize: 11 }}>
          {f2(p.proj)}
        </T>
      </View>
    </PlayerPress>
  );
}

export function Lineups({ m, bare, myId }: { m: Matchup; bare?: boolean; myId?: string | null }) {
  const { managers } = useLeague();
  const c = useColors();
  const stripe = useStripes(Space.md);
 const [l, r] = m.away && m.away.manager === myId ? [m.away, m.home] : [m.home, m.away];
  const home = byslot(l.starters);
  const away = byslot(r?.starters ?? []);
  const n = Math.max(home.length, away.length);
  const rows = Array.from({ length: n }, (_, i) => [home[i], away[i]] as const);
  const Wrap = bare ? View : Card;
  return (
    <Wrap style={bare ? undefined : { paddingHorizontal: Space.md, paddingVertical: 0, gap: 0 }}>
      {!bare ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, marginHorizontal: -Space.md, paddingHorizontal: Space.md, backgroundColor: c.head }}>
          {[l, r].map((s, i) =>
            s ? (
              <View key={s.espnId} style={{ flexDirection: i ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
                <Avatar id={s.manager} size={26} />
                <T color={c.onHead} style={{ fontWeight: '700' }}>{managerName(managers, s.manager, s.name)}</T>
              </View>
            ) : null,
          )}
        </View>
      ) : null}
      {rows.map(([h, a], i) => (
        <View
          key={i}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingVertical: Space.sm,
            ...stripe(i),
          }}>
          <PlayerCell p={h} align="left" best={!!h && !!a && h.pts > a.pts} />
          <T kind="small" style={{ width: 36, textAlign: 'center', fontSize: 11, fontWeight: '700', backgroundColor: c.row, borderRadius: 5, paddingVertical: 4, overflow: 'hidden' }}>
            {slotName((h ?? a)!.slot).replace('D/ST', 'DEF')}
          </T>
          <PlayerCell p={a} align="right" best={!!h && !!a && a.pts > h.pts} />
        </View>
      ))}
    </Wrap>
  );
}

function NumberCell({ x, bold, right }: { x: { v: string; sub?: string }; bold: boolean; right?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: right ? 'flex-end' : 'flex-start' }}>
      <T kind="num" style={{ fontSize: 15, fontWeight: bold ? '800' : '500' }}>
        {x.v}
      </T>
      {x.sub ? (
        <T kind="small" muted numberOfLines={1} style={{ fontSize: 11 }}>
          {x.sub}
        </T>
      ) : null}
    </View>
  );
}

// What the lineups could have done, under a finished game's recap. Yours on the left, like the card at the top.
export function GameNumbers({ m, myId }: { m: Matchup; myId?: string | null }) {
  const { managers } = useLeague();
  const c = useColors();
  const stripe = useStripes(Space.md);
  if (!m.away || !m.home.starters?.length || !m.away.starters?.length) return null;
  const pair = m.away.manager === myId ? [m.away, m.home] : [m.home, m.away];
  const top = (ps: Player[]) => ps.reduce<Player | null>((a, p) => (!a || p.pts > a.pts ? p : a), null);
  const nums = pair.map((s) => {
    const best = Math.max(bestLineup(s), s.score);
    return {
      proj: s.starters.reduce((a, p) => a + (p.proj || 0), 0),
      best,
      left: best - s.score,
      pct: best > 0 ? Math.round((100 * s.score) / best) : 0,
      starter: top(s.starters),
      bench: top((s.bench ?? []).filter((p) => p.slot !== 'IR')),
    };
  });
  const [a, b] = nums;
  // win: which side is better, shown in bold.
  const rows: { label: string; cells: { v: string; sub?: string }[]; win: number }[] = [
    { label: 'Projected', cells: nums.map((n) => ({ v: f2(n.proj) })), win: a.proj - b.proj },
    { label: 'Optimal lineup', cells: nums.map((n) => ({ v: f2(n.best) })), win: a.best - b.best },
    { label: 'Left on bench', cells: nums.map((n) => ({ v: f2(n.left) })), win: b.left - a.left },
    { label: '% of optimal', cells: nums.map((n) => ({ v: `${n.pct}%` })), win: a.pct - b.pct },
    ...(['starter', 'bench'] as const).map((k) => ({
      label: k === 'starter' ? 'Top starter' : 'Top bench',
      cells: nums.map((n) => (n[k] ? { v: f2(n[k].pts), sub: short(n[k]) } : { v: '–' })),
      win: (a[k]?.pts ?? 0) - (b[k]?.pts ?? 0),
    })),
  ];
  return (
    <Card style={{ paddingHorizontal: Space.md, paddingVertical: 0, gap: 0 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, marginHorizontal: -Space.md, paddingHorizontal: Space.md, backgroundColor: c.head }}>
        {pair.map((s) => (
          <T key={s.espnId} color={c.onHead} style={{ fontWeight: '700' }}>
            {managerName(managers, s.manager, s.name)}
          </T>
        ))}
      </View>
      {rows.map((r, i) => (
        <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10, ...stripe(i) }}>
          <NumberCell x={r.cells[0]} bold={r.win > 0} />
          <T kind="small" muted style={{ width: 104, textAlign: 'center', fontSize: 13 }}>
            {r.label}
          </T>
          <NumberCell x={r.cells[1]} bold={r.win < 0} right />
        </View>
      ))}
    </Card>
  );
}

export function Bench({ side }: { side: Side }) {
  const { managers } = useLeague();
 const stripe = useStripes();
 if (!side.bench?.length) return null;
  return (
    <View style={{ gap: Space.xs }}>
      <T kind="kicker" muted>
        {managerName(managers, side.manager, side.name)}’s bench
      </T>
      <Card style={{ gap: 0, paddingVertical: 0 }}>
        {side.bench.map((p, i) => (
          <PlayerPress
            key={`${p.id}-${i}`}
            id={p.id}
            name={p.name}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: Space.sm,
              paddingVertical: Space.sm,
              ...stripe(i),
            }}>
            <PlayerImage p={p} size={26} />
            <T kind="small" style={{ flex: 1 }} numberOfLines={1}>
              {p.name}{' '}
              <T kind="small" muted>
                {p.pos} · {p.nfl}
                {p.slot === 'IR' ? ' · IR' : ''}
                {(p.status ?? p.tag) && !(p.slot === 'IR' && /^(ir|injury.?reserve)$/i.test((p.status ?? p.tag)!)) ? ` · ${statusLabel(p.status ?? p.tag)}` : ''}
              </T>
            </T>
            <T kind="num" style={{ fontSize: 15 }}>
              {f2(p.pts)}
            </T>
          </PlayerPress>
        ))}
      </Card>
    </View>
  );
}

