import { router } from 'expo-router';
import { View } from 'react-native';

import { SiteHeader } from '@/components/site-header';
import { Card, Empty, Heading, LinkRow, Page, Section, T } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { Space } from '@/lib/theme';

// rules.json from the site. Anything still starting with "Fill in" is a placeholder and is hidden.
const real = (s?: string) => !!s && !/^fill in/i.test(s.trim());

export default function Rules() {
  const { rules } = useLeague();
  if (!rules) {
    return (
      <Page header={<SiteHeader active="rules" />}>
        <Empty title="Rules didn't load" body="Pull down to try again." />
      </Page>
    );
  }
  return (
    <Page header={<SiteHeader active="rules" />} footnote>
      <Heading big kicker={real(rules.updated) ? `Agreed ${rules.updated}` : 'House rules'} title="Rules" />
      {rules.buyIn || rules.payouts?.length ? (
        <Section title="Money">
          <Card style={{ gap: Space.sm }}>
            {rules.buyIn && real(rules.buyIn.amount) ? (
              <View>
                <T kind="h3">Buy-in: {rules.buyIn.amount}</T>
                {real(rules.buyIn.due) ? (
                  <T kind="small" muted>
                    {rules.buyIn.due}
                  </T>
                ) : null}
              </View>
            ) : null}
            {rules.payouts?.map((p) => (
              <View key={p.place} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T>{p.place}</T>
                <T kind="num">{p.amount}</T>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}

      {rules.lastPlace && real(rules.lastPlace.text) ? (
        <Section title={rules.lastPlace.title}>
          <T>{rules.lastPlace.text}</T>
        </Section>
      ) : null}

      {rules.rules?.map((r) => (
        <Section key={r.title} title={r.title}>
          {Array.isArray(r.text) ? (
            <View style={{ gap: Space.xs }}>
              {r.text.filter(real).map((t) => (
                <T key={t}>• {t}</T>
              ))}
            </View>
          ) : real(r.text) ? (
            <T>{r.text}</T>
          ) : null}
        </Section>
      ))}

      <Card style={{ paddingVertical: Space.xs, gap: 0 }}>
        <LinkRow
          label="ESPN league settings"
          detail="Scoring, roster, waivers"
          onPress={() => router.push({ pathname: '/site', params: { path: 'rules', title: 'League settings' } })}
        />
      </Card>
    </Page>
  );
}
