import { ScrollView, View } from 'react-native';

import { BracketGameCard } from '@/components/bracket';
import { Avatar, Card, Empty, Heading, Loading, Page, T } from '@/components/ui';
import { buildBracket } from '@/lib/bracket';
import { managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Space, useColors } from '@/lib/theme';

const COL = 196;
const GAME_H = 128; // room for a live game's projections and label

export default function BracketScreen() {
  const { season, managers } = useLeague();
  const c = useColors();
  if (!season) {
    return (
      <Page>
        <Loading />
      </Page>
    );
  }
  const b = buildBracket(season);
  if (!b) {
    return (
      <Page>
        <Empty title="No bracket yet" />
      </Page>
    );
  }
  const reg = season.regularSeasonWeeks;
  const rw = season.settings?.playoffRoundWeeks || 1;
  const first = b.rounds[0].length;
  const height = first * (GAME_H + Space.md);
  const byes = b.rounds[0].filter((g) => !g.a || !g.b).length;

  return (
    <Page footnote={false}>
      <Heading big kicker={`${season.season} playoffs`} title="Bracket" lede={b.projected ? 'If the standings hold.' : undefined} />
      {b.champion ? (
        <Card featured style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
          <T style={{ fontSize: 34 }}>🏆</T>
          <Avatar id={b.champion.team.manager} size={44} />
          <View style={{ flex: 1 }}>
            <T kind="small" color="rgba(243,245,239,0.75)">
              {season.season} champion
            </T>
            <T kind="display" color="#fff" style={{ fontSize: 30 }}>
              {managerName(managers, b.champion.team.manager, b.champion.team.name)}
            </T>
          </View>
        </Card>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.xl }} contentContainerStyle={{ paddingHorizontal: Space.xl, gap: Space.md }}>
        {b.rounds.map((games, r) => (
          <View key={r} style={{ width: COL }}>
            <T kind="kicker" color={c.accentText} style={{ marginBottom: 2 }}>
              {b.names[r]}
            </T>
            <T kind="small" muted style={{ marginBottom: Space.sm }}>
              Week {reg + r * rw + 1}
              {rw > 1 ? `–${reg + (r + 1) * rw}` : ''}
            </T>
            <View style={{ height, justifyContent: 'space-around' }}>
              {games.map((g, i) => (
                <BracketGameCard key={i} g={g} width={COL} />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
      <T kind="small" muted>
        Top {season.playoffTeams} make it{byes ? `; the top ${byes === 1 ? 'seed gets a bye' : `${byes} seeds get byes`}` : ''}. No reseeding. Tap a
        game for lineups.
      </T>
    </Page>
  );
}
