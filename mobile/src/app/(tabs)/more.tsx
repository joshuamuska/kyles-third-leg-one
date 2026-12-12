import { router } from 'expo-router';
import { View } from 'react-native';

import { Avatar, Card, Divider, LinkRow, Page, Section, T } from '@/components/ui';
import { managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { Space } from '@/lib/theme';

// The website pages that don't have their own app screen yet open in an in-app browser.
const SITE_PAGES: [string, string][] = [
  ['Head-to-head', 'ledger/versus'],
  ['Rivalries', 'ledger/rivalries'],
  ['Trophy case', 'ledger/trophies'],
  ['Records', 'ledger/records'],
  ['Playoff brackets', 'ledger/brackets'],
  ['Draft recap', 'ledger/draft'],
  ['Rosters', 'rosters'],
  ['Transactions', 'rosters/transactions'],
];

export default function League() {
  const { managers } = useLeague();
  const me = useMe();
  const active = Object.entries(managers).filter(([, m]) => m.status !== 'former');
  const former = Object.entries(managers).filter(([, m]) => m.status === 'former');

  return (
    <Page kicker="Kyle's 3rd Leg · since 2018" title="League">
      <Card style={{ paddingVertical: Space.xs, gap: 0 }}>
        <LinkRow
          label="You & notifications"
          detail={me.id ? managerName(managers, me.id) : 'Not set'}
          onPress={() => router.push('/settings')}
        />
      </Card>

      <Section title="Managers">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.md }}>
          {active.map(([id, m]) => (
            <Card
              key={id}
              style={{ width: '30%', flexGrow: 1, alignItems: 'center', padding: Space.md }}
              onPress={() => router.push({ pathname: '/manager/[id]', params: { id } })}>
              <Avatar id={id} size={52} />
              <T kind="h3" numberOfLines={1}>
                {m.name}
              </T>
              {m.role ? (
                <T kind="small" muted>
                  {m.role}
                </T>
              ) : null}
            </Card>
          ))}
        </View>
        {former.length ? (
          <T kind="small" muted>
            Former:{' '}
            {former.map(([id, m], i) => (
              <T
                key={id}
                kind="small"
                style={{ textDecorationLine: 'underline' }}
                onPress={() => router.push({ pathname: '/manager/[id]', params: { id } })}>
                {m.name}
                {i < former.length - 1 ? ', ' : ''}
              </T>
            ))}
          </T>
        ) : null}
      </Section>

      <Section title="The Ledger">
        <Card style={{ paddingVertical: Space.xs, gap: 0 }}>
          <LinkRow label="League history" detail="2021 on" onPress={() => router.push('/history')} />
          <Divider />
          <LinkRow label="Rules & payouts" onPress={() => router.push('/rules')} />
          {SITE_PAGES.map(([label, path]) => (
            <View key={path}>
              <Divider />
              <LinkRow label={label} onPress={() => router.push({ pathname: '/site', params: { path, title: label } })} />
            </View>
          ))}
          <Divider />
          <LinkRow label="Full website" onPress={() => router.push({ pathname: '/site', params: { path: '' } })} />
        </Card>
      </Section>
    </Page>
  );
}
