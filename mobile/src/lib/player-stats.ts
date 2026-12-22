// Weekly NFL stats behind the player pages, from data/players/<season>.json on the website. It's only
// downloaded when a player page is opened, and the last copy stays on the phone.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { SITE_URL } from '@/lib/config';
import type { LogRow } from '@/lib/players';
import type { Season } from '@/lib/types';

// Short names match scripts/update.py (OFFENSE and WEEK_STATS). A stat that's missing was zero.
export type StatKey =
  | 'cmp' | 'att' | 'payd' | 'patd' | 'int' | 'car' | 'ruyd' | 'rutd' | 'tgt' | 'rec' | 'reyd' | 'retd' | 'fum'
  | 'fgm' | 'fga' | 'xpm' | 'xpa' | 'sack' | 'dint' | 'fr' | 'dtd' | 'pa' | 'ya';
export type StatLine = Partial<Record<StatKey, number>>;
export type StatWeek = { pts?: number; proj?: number; opp?: string; stats?: StatLine };
export type StatPlayer = { name: string; pos: string; weeks: Record<string, StatWeek> };
type StatFile = { season: number; players: Record<string, StatPlayer> };

const KEY = 'player-stats';
let memory: { updated: string; file: StatFile } | null = null;

// The stats update with the season file, so they're fetched again when that has changed.
export function usePlayerStats(season: Season | null): { file: StatFile | null; loading: boolean } {
  const [file, setFile] = useState<StatFile | null>(memory?.file ?? null);
  const [loading, setLoading] = useState(true);
  const year = season?.season;
  const updated = season?.updated;
  useEffect(() => {
    if (!year || !updated) return;
    let on = true;
    const show = (f: StatFile) => {
      if (on && f.season === year) setFile(f);
    };
    (async () => {
      if (memory?.updated === updated) return show(memory.file);
      if (!memory) {
        const saved = await AsyncStorage.getItem(KEY).catch(() => null);
        if (saved) show(JSON.parse(saved) as StatFile);
      }
      const r = await fetch(`${SITE_URL}data/players/${year}.json?t=${encodeURIComponent(updated)}`);
      if (!r.ok) return;
      const text = await r.text();
      const f = JSON.parse(text) as StatFile;
      memory = { updated, file: f };
      show(f);
      await AsyncStorage.setItem(KEY, text);
    })()
      .catch(() => {})
      .finally(() => on && setLoading(false));
    return () => {
      on = false;
    };
  }, [year, updated]);
  return { file: file && file.season === year ? file : null, loading };
}

// The league's weeks plus the ones he played while on nobody's team (or on a team with no game).
export function fullLog(log: LogRow[], player: StatPlayer | undefined, season: Season): LogRow[] {
  if (!player) return log;
  const mine = new Map(log.map((g) => [g.week, g]));
  const rows = log.map((g) => {
    const w = player.weeks[g.week];
    return w ? { ...g, opp: w.opp, stats: w.stats } : g;
  });
  for (const [k, w] of Object.entries(player.weeks)) {
    const week = Number(k);
    if (mine.has(week)) continue;
    const final = season.seasonOver || week < season.currentWeek;
    if (final && w.pts == null) continue; // projected, then didn't play
    rows.push({ week, final, key: null, espnId: null, started: false, slot: '', pts: w.pts ?? 0, proj: w.proj ?? 0, played: w.pts != null || !final, opp: w.opp, stats: w.stats });
  }
  return rows.sort((a, b) => a.week - b.week);
}

const n = (v: number | undefined) => v ?? 0;

// "7 rec, 112 yds, 1 TD, 10 tgt"
export function statLine(s: StatLine | undefined, pos: string): string {
  if (!s) return '';
  const out: string[] = [];
  if (pos === 'K') {
    if (s.fga) out.push(`${n(s.fgm)}/${s.fga} FG`);
    if (s.xpa) out.push(`${n(s.xpm)}/${s.xpa} XP`);
  } else if (pos === 'D/ST') {
    if (s.pa != null) out.push(`${s.pa} pts allowed`);
    if (s.sack) out.push(`${s.sack} sack${s.sack > 1 ? 's' : ''}`);
    if (s.dint) out.push(`${s.dint} INT`);
    if (s.fr) out.push(`${s.fr} FR`);
    if (s.dtd) out.push(`${s.dtd} TD`);
  } else {
    if (s.att) out.push([`${n(s.cmp)}/${s.att}, ${n(s.payd)} yds`, s.patd ? `${s.patd} TD` : '', s.int ? `${s.int} INT` : ''].filter(Boolean).join(', '));
    const run = s.car ? [`${s.car} car, ${n(s.ruyd)} yds`, s.rutd ? `${s.rutd} TD` : ''].filter(Boolean).join(', ') : '';
    const catches = s.tgt || s.rec ? [`${n(s.rec)}/${n(s.tgt)} rec, ${n(s.reyd)} yds`, s.retd ? `${s.retd} TD` : ''].filter(Boolean).join(', ') : '';
    out.push(...(pos === 'WR' || pos === 'TE' ? [catches, run] : [run, catches]).filter(Boolean));
    if (s.fum) out.push(`${s.fum} fumble${s.fum > 1 ? 's' : ''} lost`);
    return out.join(' · ');
  }
  return out.join(', ');
}

// Season totals to show for his position: label, value, and a line under it.
export function seasonStats(log: LogRow[], pos: string): [string, string, string?][] {
  const weeks = log.filter((g) => g.final && g.played && g.stats);
  if (!weeks.length) return [];
  const t = (k: StatKey) => weeks.reduce((a, g) => a + n(g.stats![k]), 0);
  const per = (v: number) => `${(v / weeks.length).toFixed(1)} a game`;
  const ratio = (a: number, b: number, d = 1) => (b ? (a / b).toFixed(d) : '–');
  const share = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '');
  const num = (v: number) => v.toLocaleString('en-US');
  const total = (label: string, k: StatKey): [string, string, string] => [label, num(t(k)), per(t(k))];
  if (pos === 'K')
    return [
      ['Field goals', `${t('fgm')}/${t('fga')}`, share(t('fgm'), t('fga'))],
      ['Extra points', `${t('xpm')}/${t('xpa')}`, share(t('xpm'), t('xpa'))],
    ];
  if (pos === 'D/ST')
    return [total('Sacks', 'sack'), total('Interceptions', 'dint'), total('Fumbles rec.', 'fr'), ['Touchdowns', num(t('dtd'))], ['Pts allowed', ratio(t('pa'), weeks.length), 'a game'], ['Yds allowed', ratio(t('ya'), weeks.length, 0), 'a game']];
  const rush: [string, string, string?][] = [total('Carries', 'car'), total('Rush yards', 'ruyd'), ['Rush TDs', num(t('rutd')), `${ratio(t('ruyd'), t('car'))} yds a carry`]];
  const catches: [string, string, string?][] = [total('Targets', 'tgt'), ['Catches', num(t('rec')), `${share(t('rec'), t('tgt'))} caught`], total('Rec. yards', 'reyd'), ['Rec. TDs', num(t('retd')), `${ratio(t('reyd'), t('rec'))} yds a catch`]];
  const pass: [string, string, string?][] = [total('Pass yards', 'payd'), ['Pass TDs', num(t('patd'))], ['Interceptions', num(t('int'))], ['Completions', share(t('cmp'), t('att')) || '–', `${t('cmp')}/${t('att')}`]];
  const rows = pos === 'QB' ? [...pass, ...rush.slice(1)] : pos === 'RB' ? [...rush, ...catches] : [...catches, ...(t('car') >= 5 ? rush : [])];
  return t('fum') ? [...rows, ['Fumbles lost', num(t('fum'))]] : rows;
}
