import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { RollingScore, SplitBar } from '@/components/rolling-score';
import { Avatar, T } from '@/components/ui';
import { buildBracket } from '@/lib/bracket';
import { f1, gameColors, managerName, projTotal } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useGameTime, useScoreDemo } from '@/lib/preview';
import { Radius, Space, useColors, useScheme } from '@/lib/theme';
import type { Matchup, Season, Side } from '@/lib/types';

const alpha = (hex: string, a: number) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

// "Quarterfinal", "Semifinal"... for a playoff week, "Consolation", or "Week 7".
export function roundName(season: Season, week: number, m?: Matchup): string {
  if (week <= season.regularSeasonWeeks) return `Week ${week}`;
  if (m && m.type !== 'WINNERS_BRACKET') return 'Consolation';
  const rw = season.settings?.playoffRoundWeeks || 1;
  // One game, so "Quarterfinal" rather than the round's "Quarterfinals".
  return (buildBracket(season)?.names[Math.floor((week - season.regularSeasonWeeks - 1) / rw)] ?? 'Playoffs').replace(/finals$/, 'final');
}

export function LiveTag({ label = 'LIVE' }: { label?: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.accent, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#FFFFFF' }} />
      <T color="#FFFFFF" style={{ fontSize: 12, fontWeight: '700', letterSpacing: 1 }}>
        {label}
      </T>
    </View>
  );
}

// The background both split cards share: each manager's color on their half.
export function useSplit(a: string, b: string) {
  const c = useColors();
  const dark = useScheme() === 'dark';
  const [s, m] = dark ? [0.46, 0.08] : [0.24, 0.07];
  return {
    backgroundColor: c.surface,
    backgroundImage: `linear-gradient(90deg, ${alpha(a, s)} 0%, ${alpha(a, m)} 46%, ${alpha(b, m)} 54%, ${alpha(b, s * 0.9)} 100%)`,
    borderWidth: 1,
    borderColor: dark ? c.edge : c.line,
    borderRadius: Radius.xl,
    overflow: 'hidden',
  } as const;
}

// Test version only: made-up points every few seconds, to see the scores roll without a game on.
function useDemoPoints(): [number, number] {
  const on = useScoreDemo();
  const [add, setAdd] = useState<[number, number]>([0, 0]);
  useEffect(() => {
    if (!on) return;
    let n = 0;
    const t = setInterval(() => {
      n += 1;
      const pts = [6.4, 1.8, 7.12, 3.5][n % 4];
      setAdd(([a, b]) => (n % 2 ? [a + pts, b] : [a, b + pts]));
    }, 3000);
    return () => {
      clearInterval(t);
      setAdd([0, 0]);
    };
  }, [on]);
  return add;
}

// The big split-color game card: yours on the left with your color, your opponent's on the right.
export function GameHero({ m, week, myId, label, open = true }: { m: Matchup; week: number; myId?: string | null; label?: string; open?: boolean }) {
  const { managers, season } = useLeague();
  const c = useColors();
  const demo = useScoreDemo();
  const [addA, addB] = useDemoPoints();
  const playing = useGameTime() || demo;
  const [me, opp] = m.away && m.away.manager === myId ? [m.away, m.home] : [m.home, m.away];
  const [ca, cb] = gameColors(managers, me.manager, opp?.manager, c);
  const split = useSplit(ca, opp ? cb : ca);
  const round = useMemo(() => (season ? roundName(season, week, m) : ''), [season, week, m]);
  const started = me.score > 0 || (opp?.score ?? 0) > 0;
  const pa = projTotal(me) + addA;
  const pb = opp ? projTotal(opp) + addB : 0;
  const [sa, sb] = [me.score + addA, (opp?.score ?? 0) + addB];
  const [barA, barB] = m.final ? [sa, sb] : [pa, pb];

  const side = (s: Side, score: number, right: boolean, lead: boolean) => {
    const seed = season?.teams.find((t) => t.espnId === s.espnId)?.seed;
    return (
      <View style={{ flex: 1, alignItems: right ? 'flex-end' : 'flex-start', gap: 4 }}>
        <Pressable
          disabled={open || !s.manager}
          accessibilityLabel={managerName(managers, s.manager, s.name)}
          onPress={() => router.push({ pathname: '/manager/[id]', params: { id: s.manager! } })}>
          <Avatar id={s.manager} size={54} />
        </Pressable>
        <T numberOfLines={1} style={{ fontWeight: '700', fontSize: 16.5 }} color={lead ? c.text : c.muted}>
          {right && seed ? <T style={{ fontSize: 13.5 }} muted>{seed} seed · </T> : null}
          {managerName(managers, s.manager, s.name)}
          {!right && seed ? <T style={{ fontSize: 13.5 }} muted> · {seed} seed</T> : null}
        </T>
        <RollingScore value={score} live={playing && !m.final} size={40} color={lead ? c.text : c.muted} />
      </View>
    );
  };

  const body = (
    <View style={split}>
      <View style={{ paddingHorizontal: 18, paddingTop: Space.lg, minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T kind="kicker" muted numberOfLines={1} style={{ flexShrink: 1, marginRight: 10 }}>
          {label ? `${label} · ${round}` : round}
        </T>
        {m.final ? (
          <T kind="kicker">Final</T>
        ) : started && playing ? (
          <LiveTag />
        ) : started ? (
          <T kind="kicker" muted>
            In progress
          </T>
        ) : null}
      </View>
      {opp ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: Space.md }}>
            {side(me, sa, false, !started || sa >= sb)}
            <T kind="display" muted style={{ fontSize: 14.5, fontWeight: '600', paddingHorizontal: 4 }}>
              VS
            </T>
            {side(opp, sb, true, !started || sb >= sa)}
          </View>
          <View style={{ paddingHorizontal: 18, paddingBottom: 18, paddingTop: 2, gap: 6 }}>
            {!m.final ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T kind="small" muted>
                  Proj {f1(pa)}
                </T>
                <T kind="small" muted>
                  Proj {f1(pb)}
                </T>
              </View>
            ) : null}
            <SplitBar a={barA} b={barB} colors={[ca, cb]} empty={c.row} />
          </View>
        </>
      ) : (
        <View style={{ padding: 18, flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
          <Avatar id={me.manager} size={54} />
          <T kind="name">Bye week</T>
        </View>
      )}
    </View>
  );
  if (!open) return body;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/matchup/[key]', params: { key: m.key } })}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      {body}
    </Pressable>
  );
}
