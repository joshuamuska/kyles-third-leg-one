import { router } from 'expo-router';
import { Fragment } from 'react';

import { SiteHeader } from '@/components/site-header';
import { Card, Divider, Heading, LinkRow, Page } from '@/components/ui';
import { useMe } from '@/lib/me';
import { Space } from '@/lib/theme';

// The League tab: everything that isn't this week, all in one list.
export default function League() {
  const me = useMe();
  const go = (path: string) => () => router.push(path as never);
  const rows: [string, string, string][] = [
    ['Seasons', 'Every season’s final standings, back to 2021', '/seasons'],
    ['Managers', 'Career records, titles and each manager’s history', '/managers'],
    ['Draft recap', 'Report cards, best values, biggest busts and the full board', '/draft'],
    ['The Ledger', 'Head-to-head, rivalries, trophies, records and the draft', '/ledger'],
    ['Rules', 'House rules, scoring and the payout', '/rules'],
  ];
  return (
    <Page header={<SiteHeader active="league" title="League" />} footnote>
      <Heading title="History and the record books" />
      <Card style={{ gap: 0, paddingVertical: Space.xs }}>
        {rows.map(([label, sub, path], i) => (
          <Fragment key={path}>
            {i ? <Divider /> : null}
            <LinkRow label={label} sub={sub} onPress={go(path)} />
          </Fragment>
        ))}
      </Card>
      <Heading title="More" />
      <Card style={{ gap: 0, paddingVertical: Space.xs }}>
        <LinkRow label="League bank" sub="Dues, pick’em pots and payouts: who’s paid and who owes" onPress={go('/bank')} />
        <Divider />
        <LinkRow label="League website" sub="The full site, in the app" onPress={go('/site')} />
        <Divider />
        <LinkRow
          label="Settings"
          sub={me.id ? 'Notifications, your PIN, light or dark mode' : 'Sign in with the league passcode and your PIN'}
          onPress={go('/settings')}
        />
      </Card>
    </Page>
  );
}
