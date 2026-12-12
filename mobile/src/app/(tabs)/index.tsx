import { router } from 'expo-router';
import { View } from 'react-native';

import { MatchupCard } from '@/components/matchup-card';
import { Avatar, Card, Empty, Loading, Page, Section, T } from '@/components/ui';
import { ago, f2, managerName, rec } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { Space, useColors } from '@/lib/theme';
import type { AwardKey, Season, Week } from '@/lib/types';

const AWARD_LABELS: [AwardKey, string][] = [
  ['high', 'High score'],
  ['low', 'Low score'],
  ['blowout', 'Biggest blowout'],
  ['close', 'Closest win'],
  ['lucky', 'Luckiest win'],
  ['unlucky', 'Toughest loss'],
];

function Awards({ season, week }: { season: Season; week: Week }) {
  const { managers } = useLeague();
  const c = useColors();
  const byId = new Map(season.teams.map((t) => [t.espnId, t]));
  const rows = AWARD_LABELS.filter(([k]) => week.awards?.[k]?.length);
  if (!rows.length) return null;
  return (
    <Section
      title={`Week ${week.week} awards`}
      action={
        <T
          kind="small"
          color={c.accentText}
          onPress={() => router.push({ pathname: '/week/[week]', params: { week: String(week.week) } })}>
          All games ›
        </T>
      }>
      <Card style={{ gap: Space.md }}>
        {rows.map(([k, label]) => {
          const ids = week.awards![k]!;
          return (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
              <T kind="small" muted style={{ width: 120 }}>
                {label}
              </T>
              <View style={{ flexDirection: 'row', gap: Space.xs }}>
                {ids.map((id) => (
                  <Avatar key={id} id={byId.get(id)?.manager} size={24} />
                ))}
              </View>
              <T kind="h3" style={{ flex: 1 }} numberOfLines={1}>
                {ids.map((id) => managerName(managers, byId.get(id)?.manager, byId.get(id)?.name)).join(', ')}
              </T>
            </View>
          );
        })}
      </Card>
    </Section>
  );
}

export default function ThisWeek() {
  const { season, articles, managers } = useLeague();
  const me = useMe();
  const c = useColors();

  if (!season) {
    return (
      <Page title="This Week">
        <Loading label="Loading the league…" />
      </Page>
    );
  }

  const current = season.weeks.find((w) => w.week === season.currentWeek) ?? season.weeks.at(-1);
  const lastFinal = [...season.weeks].reverse().find((w) => w.final);
  const latest = articles?.weeks.filter((a) => a.headline).at(-1);
  const matchups = current?.matchups ?? [];
  const isMine = (m: (typeof matchups)[number]) =>
    !!me.id && (m.home.manager === me.id || m.away?.manager === me.id);
  const sorted = [...matchups].sort((a, b) => Number(isMine(b)) - Number(isMine(a)));
  const champ = season.seasonOver ? season.teams.find((t) => t.final === 1) : undefined;
  const myTeam = me.id ? season.teams.find((t) => t.manager === me.id) : undefined;

  return (
    <Page
      kicker={`${season.season} · ${current?.playoff ? 'Playoffs, ' : ''}Week ${current?.week ?? '–'}`}
      title="This Week">
      {champ ? (
        <Card style={{ alignItems: 'center', borderColor: c.champ, borderWidth: 2 }}>
          <T kind="kicker" color={c.champ}>
            {season.season} champion
          </T>
          <Avatar id={champ.manager} size={64} />
          <T kind="h2">{managerName(managers, champ.manager, champ.owner)}</T>
          <T muted>
            {champ.name.trim()} · {rec(champ)}
          </T>
        </Card>
      ) : null}

      {myTeam ? (
        <T kind="small" muted>
          You: {myTeam.name.trim()} · {rec(myTeam)} · {f2(myTeam.pf)} PF{myTeam.seed ? ` · ${myTeam.seed} seed` : ''}
        </T>
      ) : null}

      <View style={{ gap: Space.md }}>
        {sorted.length ? (
          sorted.map((m) => <MatchupCard key={m.key} m={m} mine={isMine(m)} />)
        ) : (
          <Empty title="No games this week" body="The schedule shows up once ESPN posts it." />
        )}
      </View>

      {latest ? (
        <Section title="Latest roundup">
          <Card onPress={() => router.push({ pathname: '/article/[week]', params: { week: String(latest.week) } })}>
            <T kind="kicker" color={c.accentText}>
              Week {latest.week}
            </T>
            <T kind="h2">{latest.headline}</T>
            {latest.subtitle ? <T muted>{latest.subtitle}</T> : null}
          </Card>
        </Section>
      ) : null}

      {lastFinal ? <Awards season={season} week={lastFinal} /> : null}

      <T kind="small" muted style={{ textAlign: 'center' }}>
        Scores update from ESPN once a day · last update {ago(season.updated.replace(/\+00:00$/, 'Z'))}
      </T>
    </Page>
  );
}
