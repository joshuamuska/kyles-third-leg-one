import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Card, Note, Page, Section, T } from '@/components/ui';
import { managerName, ord } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Space, useColors } from '@/lib/theme';
import { useAllHistory } from '@/lib/history';
import type { HistoryRow } from '@/lib/types';

export default function History() {
  const { managers } = useLeague();
  const c = useColors();
  const rows = useAllHistory();
  const years = [...new Set(rows.map((r) => r.year))].sort((a, b) => b - a);
  const champs = years.map((y) => rows.find((r) => r.year === y && r.place === 1)).filter(Boolean) as HistoryRow[];

  return (
    <Page kicker="Kyle's 3rd Leg" title="History">
      <Section title="Champions">
        <Card style={{ gap: Space.md }}>
          {champs.map((r) => (
            <View key={r.year} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
              <T kind="num" color={c.champ} style={{ width: 48 }}>
                {r.year}
              </T>
              <Avatar id={r.id} size={30} />
              <View style={{ flex: 1 }}>
                <T kind="h3">{managerName(managers, r.id, r.id)}</T>
                <T kind="small" muted>
                  {r.team} · {r.w}-{r.l}
                </T>
              </View>
            </View>
          ))}
        </Card>
      </Section>

      {years.map((y) => (
        <Section key={y} title={String(y)}>
          <Card style={{ gap: 0, paddingVertical: Space.xs }}>
            {rows
              .filter((r) => r.year === y)
              .sort((a, b) => a.place - b.place)
              .map((r, i) => (
                <Pressable
                  key={r.id}
                  onPress={() => router.push({ pathname: '/manager/[id]', params: { id: r.id } })}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Space.md,
                    paddingVertical: Space.sm,
                    borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
                    borderTopColor: c.line,
                  }}>
                  <T kind="num" muted style={{ width: 36 }}>
                    {ord(r.place)}
                  </T>
                  <View style={{ flex: 1 }}>
                    <T kind="h3" style={{ fontSize: 15 }}>
                      {managerName(managers, r.id, r.id)}
                    </T>
                    <T kind="small" muted numberOfLines={1}>
                      {r.team}
                    </T>
                  </View>
                  <T kind="num" style={{ fontSize: 15 }}>
                    {r.w}-{r.l}
                  </T>
                  <T kind="small" muted style={{ width: 22, textAlign: 'right' }}>
                    {r.po ? 'PO' : ''}
                  </T>
                </Pressable>
              ))}
          </Card>
        </Section>
      ))}

      <Note>
        2021–2025 were rebuilt by hand from saved league records, so they have final standings only. Points, matchups and
        head-to-head begin with the 2026 ESPN season. PO = made the playoffs.
      </Note>
    </Page>
  );
}
