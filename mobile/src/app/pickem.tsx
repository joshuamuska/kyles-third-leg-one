import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Button, Card, Empty, Heading, Kicker, Loading, Note, Page, T } from '@/components/ui';
import { f1, managerName, projTotal, rec } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { pickemLocks, pickemMine, pickemPublic, pickemSet, type Pick } from '@/lib/supabase';
import { Space, useColors } from '@/lib/theme';
import type { Matchup, Season, Side } from '@/lib/types';

// Pick'em: pick the winner of every league game before the week's first kickoff. Picks are hidden
// from everyone else until then. The leaderboard counts every locked week with final scores.

const winnerOf = (m: Matchup) => (!m.final || !m.away ? null : m.home.score > m.away.score ? m.home.espnId : m.away.score > m.home.score ? m.away.espnId : null);

function Leaderboard({ season, picks, locked }: { season: Season; picks: Pick[]; locked: Set<number> }) {
  const { managers } = useLeague();
  const me = useMe();
  const c = useColors();
  const games = new Map(season.weeks.flatMap((w) => w.matchups.map((m) => [m.key, m] as const)));
  const rows = new Map<string, { w: number; l: number; weeks: Set<number> }>();
  for (const p of picks) {
    if (!locked.has(p.week) || p.pick == null) continue;
    const m = games.get(p.matchup_key);
    const win = m ? winnerOf(m) : null;
    if (win == null) continue;
    const r = rows.get(p.manager) ?? { w: 0, l: 0, weeks: new Set<number>() };
    if (p.pick === win) r.w++;
    else r.l++;
    r.weeks.add(p.week);
    rows.set(p.manager, r);
  }
  const list = [...rows.entries()].sort((a, b) => b[1].w - a[1].w || a[1].l - b[1].l);
  if (!list.length)
    return (
      <Card>
        <T muted>The leaderboard starts once the first week of picks has final scores.</T>
      </Card>
    );
  return (
    <Card style={{ gap: 0, paddingVertical: Space.xs }}>
      {list.map(([id, r], i) => (
        <View
          key={id}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: Space.md,
            paddingVertical: 10,
            borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
            borderTopColor: c.line,
            backgroundColor: id === me.id ? c.accentSoft : 'transparent',
            marginHorizontal: -Space.lg,
            paddingHorizontal: Space.lg,
          }}>
          <T kind="num" muted style={{ width: 22 }}>
            {i + 1}
          </T>
          <Avatar id={id} size={30} />
          <T style={{ flex: 1, fontWeight: '600' }}>{managers[id]?.name ?? id}</T>
          <View style={{ alignItems: 'flex-end' }}>
            <T kind="num">
              {r.w}-{r.l}
            </T>
            <T kind="small" muted>
              {Math.round((100 * r.w) / Math.max(1, r.w + r.l))}% · {r.weeks.size} wk{r.weeks.size === 1 ? '' : 's'}
            </T>
          </View>
        </View>
      ))}
    </Card>
  );
}

export default function Pickem() {
  const { season, managers } = useLeague();
  const me = useMe();
  const c = useColors();
  const [locks, setLocks] = useState<Map<number, string> | null>(null);
  const [all, setAll] = useState<Pick[]>([]);
  const [mine, setMine] = useState<Map<string, number>>(new Map());
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const year = season?.season;
  const load = useCallback(async () => {
    if (!year) return;
    try {
      const [l, pub, my] = await Promise.all([
        pickemLocks(year),
        pickemPublic(year),
        me.id && me.passcode ? pickemMine(year, me.id, me.passcode) : Promise.resolve([]),
      ]);
      setLocks(new Map(l.map((x) => [x.week, x.lock_at])));
      setAll(pub);
      setMine(new Map(my.map((p) => [p.matchup_key, p.pick!])));
      setErr(null);
      setNow(Date.now());
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setLocks((cur) => cur ?? new Map());
    }
  }, [year, me.id, me.passcode]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const lockedWeeks = useMemo(
    () => new Set([...(locks ?? new Map<number, string>()).entries()].filter(([, t]) => new Date(t).getTime() <= now).map(([w]) => w)),
    [locks, now],
  );

  if (!season || !locks) {
    return (
      <Page onRefresh={load}>
        <Loading />
      </Page>
    );
  }

  const wk = season.weeks.find((w) => w.week === season.currentWeek);
  const lockAt = wk ? locks.get(wk.week) : undefined;
  const isLocked = !!wk && lockedWeeks.has(wk.week);
  const open = !!wk && !!lockAt && !isLocked;
  const games = (wk?.matchups ?? []).filter((m) => m.away);
  const lockText = lockAt
    ? new Date(lockAt).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' })
    : null;
  const pickedBy = (key: string, team: number) => all.filter((p) => p.matchup_key === key && p.pick === team).map((p) => p.manager);
  const whoPicked = wk ? [...new Set(all.filter((p) => p.week === wk.week).map((p) => p.manager))] : [];

  const choose = async (m: Matchup, team: number) => {
    if (!me.id || !open || !wk) return;
    const before = mine.get(m.key);
    setMine(new Map(mine).set(m.key, team));
    setSaving(m.key);
    try {
      await pickemSet(season.season, wk.week, m.key, team, me.id, me.passcode);
      setErr(null);
    } catch (e) {
      const next = new Map(mine);
      if (before == null) next.delete(m.key);
      else next.set(m.key, before);
      setMine(next);
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(null);
    }
  };

  const teamButton = (m: Matchup, s: Side) => {
    const on = mine.get(m.key) === s.espnId;
    const team = season.teams.find((t) => t.espnId === s.espnId);
    const win = winnerOf(m);
    const result = isLocked && on && win != null ? (win === s.espnId ? '✓' : '✗') : null;
    return (
      <Pressable
        disabled={!open || !me.id}
        onPress={() => choose(m, s.espnId)}
        style={({ pressed }) => ({
          flex: 1,
          alignItems: 'center',
          gap: 4,
          padding: Space.md,
          borderRadius: 14,
          borderWidth: 2,
          borderColor: on ? c.accent : c.line,
          backgroundColor: on ? c.accentSoft : 'transparent',
          opacity: pressed ? 0.6 : 1,
        })}>
        <Avatar id={s.manager} size={44} />
        <T style={{ fontWeight: '700' }}>{managerName(managers, s.manager, s.name)}</T>
        <T kind="small" muted>
          {team ? rec(team) : ''}
          {!isLocked ? ` · proj ${f1(projTotal(s))}` : ` · ${s.score.toFixed(2)}`}
        </T>
        {isLocked ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 2, minHeight: 20 }}>
            {pickedBy(m.key, s.espnId).map((id) => (
              <Avatar key={id} id={id} size={20} />
            ))}
          </View>
        ) : null}
        {result ? (
          <T style={{ fontWeight: '800' }} color={result === '✓' ? c.up : c.down}>
            {result}
          </T>
        ) : null}
      </Pressable>
    );
  };

  return (
    <Page onRefresh={load} footnote={false}>
      <Heading
        big
        kicker={wk ? `Week ${wk.week}` : 'Pick’em'}
        title="Pick’em"
        lede="Picks lock at the week’s first kickoff."
      />
      {err ? <Note tone="warn">{err}</Note> : null}
      {!me.id ? (
        <Card style={{ gap: Space.md }}>
          <T>Sign in from Settings (league passcode and your PIN) to make picks.</T>
          <Button label="Open Settings" onPress={() => router.push('/settings')} />
        </Card>
      ) : null}

      {!wk || !lockAt ? (
        <Empty
          title="Picks aren’t open yet"
          body="Each week opens once ESPN posts the matchups (usually Tuesday) and locks at the first NFL kickoff."
        />
      ) : (
        <View style={{ gap: Space.md }}>
          <Kicker label={isLocked ? 'Locked: everyone’s picks' : `Locks ${lockText}`} />
          {open && me.id ? (
            <T kind="small" muted>
              {games.filter((m) => mine.has(m.key)).length} of {games.length} picked. Picks save when you tap; change them any
              time before the lock.
            </T>
          ) : null}
          {games.map((m) => (
            <Card key={m.key} style={{ gap: Space.sm }}>
              <View style={{ flexDirection: 'row', gap: Space.md, alignItems: 'stretch' }}>
                {teamButton(m, m.home)}
                <View style={{ justifyContent: 'center' }}>
                  <T kind="kicker" muted>
                    {saving === m.key ? '…' : 'vs'}
                  </T>
                </View>
                {teamButton(m, m.away!)}
              </View>
              {open && me.id ? (
                <T kind="small" style={{ textAlign: 'center' }} color={mine.has(m.key) ? c.up : c.muted}>
                  {saving === m.key ? 'Saving…' : mine.has(m.key) ? '✓ Saved' : 'Tap a team to pick'}
                </T>
              ) : null}
            </Card>
          ))}
          <T kind="small" muted>
            {isLocked
              ? ''
              : whoPicked.length
                ? `Picked so far: ${whoPicked.map((id) => managers[id]?.name ?? id).join(', ')}.`
                : 'Nobody has picked yet.'}
          </T>
        </View>
      )}

      <View style={{ gap: Space.md }}>
        <Heading title="Leaderboard" />
        <Leaderboard season={season} picks={all} locked={lockedWeeks} />
      </View>
    </Page>
  );
}
