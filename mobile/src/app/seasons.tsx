import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Table } from '@/components/cards';
import { goSection, SiteHeader } from '@/components/site-header';
import { Avatar, Card, Chips, Heading, Kicker, More, Page, T } from '@/components/ui';
import { managerName, ord } from '@/lib/format';
import { useAllHistory } from '@/lib/history';
import { useLeague } from '@/lib/league';
import { Palette, Space } from '@/lib/theme';

// One season at a time: its champion and final standings. 2021–2025 are final standings only.
export default function Seasons() {
  const { managers, season } = useLeague();
  const all = useAllHistory();
  const params = useLocalSearchParams<{ year?: string }>();
  const finished = [...new Set(all.map((r) => r.year))].sort((a, b) => b - a);
  const live = season && !season.seasonOver ? season.season : null;
  const years = live && !finished.includes(live) ? [live, ...finished] : finished;
  const [picked, setPicked] = useState<number | null>(null);
  const year = picked ?? (params.year ? Number(params.year) : finished[0]);
  const rows = all.filter((r) => r.year === year).sort((a, b) => a.place - b.place);
  const champ = rows.find((r) => r.place === 1);
  const P = Palette.dark;

  return (
    <Page header={<SiteHeader active="seasons" />} footnote>
      <Heading big title={`${year} season`} lede={year === live ? 'In progress.' : 'Final standings.'} />
      <Chips options={[...years].reverse().map((y) => ({ key: y, label: String(y) }))} value={year} onChange={setPicked} />

      {year === live ? (
        <Card style={{ padding: Space.xl, gap: Space.md }}>
          <T>The {year} season is still being played. Standings, every game and the recaps are on This season.</T>
          <More label="This season" onPress={() => goSection('/live')} />
        </Card>
      ) : (
        <>
          {champ ? (
            <Card featured style={{ padding: Space.xl, flexDirection: 'row', alignItems: 'center', gap: Space.lg }}>
              <Avatar id={champ.id} size={72} />
              <View style={{ flex: 1, gap: 2 }}>
                <Kicker label={`${year} champion`} color={P.onTurf} />
                <T kind="display" color={P.onTurf} style={{ fontSize: 34, lineHeight: 36 }}>
                  {managerName(managers, champ.id, champ.id)}
                </T>
                <T color="#C9D4E5">
                  {champ.team} · {champ.w}-{champ.l}
                </T>
              </View>
            </Card>
          ) : null}
          <Table
            head={['', 'Manager', 'Team', 'Record', 'PO']}
            widths={[36, 72, 'flex', 46, 28]}
            align={['left', 'left', 'left', 'right', 'right']}
            rows={rows.map((r) => [ord(r.place), managerName(managers, r.id, r.id), r.team, `${r.w}-${r.l}`, r.po ? 'Yes' : '–'])}
            onPressRow={(i) => router.push({ pathname: '/manager/[id]', params: { id: rows[i].id } })}
          />
          <T kind="small" muted>
            PO = made the playoffs. Tap a manager for their full history.
          </T>
          {year < 2026 ? (
            <T kind="small" muted>
              Points, matchups and playoff brackets weren’t saved for {year}; only the final standings survived the move from
              NFL.com.
            </T>
          ) : null}
        </>
      )}
    </Page>
  );
}
