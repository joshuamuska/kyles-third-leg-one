import { Stack, useLocalSearchParams } from 'expo-router';

import { Bench, GameNumbers, Lineups } from '@/components/lineups';
import { GameHero } from '@/components/game-hero';
import { Empty, HowItWorks, Page, Section, T } from '@/components/ui';
import { InSeason, useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';

function findMatchup(seasons: ReturnType<typeof useLeague>['seasons'], key: string) {
  for (const s of seasons) for (const w of s.weeks) for (const m of w.matchups) if (m.key === key) return { s, w, m };
  return null;
}

export default function MatchupScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const { season, seasons } = useLeague();
  const me = useMe();
  const found = findMatchup(seasons, key);

  if (!found) {
    return (
      <Page>
        <Empty title="Couldn't find this game" body="Pull down to refresh." />
      </Page>
    );
  }
  const { s, w, m } = found;
  const away = m.away;
  // Yours first, the same order as the card at the top.
  const sides = away ? (away.manager === me.id ? [away, m.home] : [m.home, away]) : [m.home];

  const current = season?.season === s.season;

  return (
    <Page>
      <Stack.Screen options={{ title: current ? `Week ${w.week}` : `${s.season}, week ${w.week}` }} />
      <InSeason year={s.season}>
        <GameHero m={m} week={w.week} myId={me.id} open={false} />
      </InSeason>

      {m.recap ? (
        <Section title="Recap">
          <T style={{ fontSize: 16, lineHeight: 25 }}>{m.recap}</T>
          {m.final ? <GameNumbers m={m} myId={me.id} /> : null}
        </Section>
      ) : m.preview && !m.final ? (
        <Section title="Preview">
          <T style={{ fontSize: 16, lineHeight: 25 }}>{m.preview}</T>
        </Section>
      ) : null}

      {away ? (
        <Section title="Lineups">
          <Lineups m={m} myId={me.id} />
        </Section>
      ) : null}

      {sides.map((x) => (
        <Bench key={x.espnId} side={x} />
      ))}

      {m.final && m.preview ? (
        <HowItWorks label="Pregame preview">{m.preview}</HowItWorks>
      ) : null}
    </Page>
  );
}
