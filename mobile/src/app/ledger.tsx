import { router } from 'expo-router';
import { View } from 'react-native';

import { SiteHeader } from '@/components/site-header';
import { Card, Divider, Heading, LinkRow, Page } from '@/components/ui';
import { Space } from '@/lib/theme';

// The site's Ledger menu. Each page opens from the website inside the app.
const PAGES: [string, string, string][] = [
  ['Versus', 'Head-to-head and career, side by side', 'ledger/versus'],
  ['Rivalries', 'Grudges, with receipts', 'ledger/rivalries'],
  ['Trophies', 'Hardware, and the other kind', 'ledger/trophies'],
  ['Records', 'Bests, worsts and streaks', 'ledger/records'],
  ['Brackets', 'Playoffs, consolation and final places', 'ledger/brackets'],
  ['Draft Recap', 'Draft board, report cards, steals and busts', 'ledger/draft'],
];

export default function Ledger() {
  return (
    <Page header={<SiteHeader active="ledger" />} footnote>
      <Heading big title="The Ledger" lede="Head-to-head, rivalries, trophies, records, brackets and the draft." />
      <Card style={{ paddingVertical: Space.xs, gap: 0 }}>
        {PAGES.map(([label, sub, path], i) => (
          <View key={path}>
            {i ? <Divider /> : null}
            <LinkRow label={label} sub={sub} onPress={() => router.push({ pathname: '/site', params: { path, title: label } })} />
          </View>
        ))}
      </Card>
    </Page>
  );
}
