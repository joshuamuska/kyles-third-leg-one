import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Table } from '@/components/cards';
import { Heading } from '@/components/ui';
import { managerColor } from '@/lib/format';
import { useAllHistory } from '@/lib/history';
import { useLeague } from '@/lib/league';
import { allTimeRows, fmtPct, inProgress, type AllTime } from '@/lib/stats';
import { Space, useColors } from '@/lib/theme';

const COLS: { k: keyof AllTime | 'name'; label: string; width: number | 'flex'; show: (s: AllTime, name: string) => string | number; asc?: boolean }[] = [
  { k: 'name', label: 'Manager', width: 'flex', show: (_, n) => n },
  { k: 'seasons', label: 'Seasons', width: 62, show: (s) => s.seasons },
  { k: 'w', label: 'Record', width: 60, show: (s) => `${s.w}-${s.l}` },
  { k: 'p', label: 'Win %', width: 64, show: (s) => fmtPct(s.p) },
  { k: 'titles', label: 'Titles', width: 46, show: (s) => s.titles },
  { k: 'top3', label: 'Top 3', width: 46, show: (s) => s.top3 },
  { k: 'po', label: 'Playoffs', width: 60, show: (s) => s.po },
  { k: 'avg', label: 'Avg finish', width: 74, show: (s) => (s.avg == null ? '–' : s.avg.toFixed(1)), asc: true },
];

function AllTimeTable() {
  const c = useColors();
  const { managers, season } = useLeague();
  const history = useAllHistory(); // includes ESPN seasons once they're over
  const [key, setKey] = useState<string>('p');
  const [dir, setDir] = useState(-1);
  const rows = allTimeRows(managers, history, season);
  const val = (s: AllTime) => (key === 'name' ? managers[s.id].name : ((s as Record<string, unknown>)[key] as number) ?? -1);
  const sorted = [...rows].sort((a, b) => {
    const x = val(a);
    const y = val(b);
    return (x > y ? 1 : x < y ? -1 : 0) * dir || b.p - a.p;
  });
  const name = (s: AllTime) => `${managers[s.id].name}${managers[s.id].status === 'former' ? ' (former)' : ''}`;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.lg }} contentContainerStyle={{ paddingHorizontal: Space.lg }}>
      <View style={{ width: 640 }}>
        <Table
          head={COLS.map((x) => x.label + (x.k === key ? (dir > 0 ? ' ▲' : ' ▼') : ''))}
          widths={COLS.map((x, j) => (j === 0 ? 120 : x.width))}
          rows={sorted.map((s) => COLS.map((x) => x.show(s, name(s))))}
          bar={(i) => managerColor(managers, sorted[i].id, c)}
          onPressHead={(j) => {
            const k = COLS[j].k;
            if (k === key) setDir(-dir);
            else {
              setKey(k);
              setDir(COLS[j].asc || k === 'name' ? 1 : -1);
            }
          }}
          onPressRow={(i) => router.push({ pathname: '/manager/[id]', params: { id: sorted[i].id } })}
        />
      </View>
    </ScrollView>
  );
}

export function AllTimeStandings() {
  const { season } = useLeague();
  const all = useAllHistory();
  const years = [...new Set(all.map((r) => r.year))].sort((a, b) => a - b);
  if (!season || !years.length) return null;
  return (
    <View style={{ gap: Space.md }}>
      <Heading title="All-time standings" lede={`Regular season, ${years[0]}–${inProgress(season, all) ? season.season : years.at(-1)}`} />
      <AllTimeTable />
    </View>
  );
}
