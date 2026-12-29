import { router } from 'expo-router';

import { Card, LinkRow, Page } from '@/components/ui';
import { Space } from '@/lib/theme';

// The site's Ledger menu. Each page opens from the website inside the app, except Trophies, which has its own screen.
const PAGES: [string, string][] = [
  ['Versus', 'ledger/versus'],
  ['Rivalries', 'ledger/rivalries'],
  ['Trophies', 'ledger/trophies'],
  ['Records', 'ledger/records'],
  ['Brackets', 'ledger/brackets'],
  ['Draft Recap', 'ledger/draft'],
];

export default function Ledger() {
  return (
    <Page footnote>
      <Card style={{ paddingVertical: Space.xs, gap: 0 }}>
        {PAGES.map(([label, path], i) => (
          <LinkRow key={path} i={i} label={label} onPress={() => (label === 'Trophies' ? router.push('/trophies') : router.push({ pathname: '/site', params: { path, title: label } }))} />
        ))}
      </Card>
    </Page>
  );
}
