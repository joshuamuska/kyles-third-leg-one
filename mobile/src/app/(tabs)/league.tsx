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
    ['Seasons', '', '/seasons'],
    ['Managers', '', '/managers'],
    ['Draft recap', '', '/draft'],
    ['The Ledger', 'Head-to-head, rivalries, records', '/ledger'],
    ['Rules', '', '/rules'],
  ];
  return (
    <Page header={<SiteHeader active="league" title="League" />} footnote>
      <Heading title="History" />
      <Card style={{ gap: 0, paddingVertical: Space.xs }}>
        {rows.map(([label, sub, path], i) => (
          <Fragment key={path}>
            {i ? <Divider /> : null}
            <LinkRow label={label} sub={sub || undefined} onPress={go(path)} />
          </Fragment>
        ))}
      </Card>
      <Heading title="More" />
      <Card style={{ gap: 0, paddingVertical: Space.xs }}>
        <LinkRow label="League bank" onPress={go('/bank')} />
        <Divider />
        <LinkRow label="League website" onPress={go('/site')} />
        <Divider />
        <LinkRow
          label="Settings"
          sub={me.id ? undefined : 'Sign in'}
          onPress={go('/settings')}
        />
      </Card>
    </Page>
  );
}
