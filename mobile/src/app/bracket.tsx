import { View } from 'react-native';

import { BracketRounds } from '@/components/bracket';
import { Trophy } from '@/components/trophy';
import { Avatar, Card, Empty, Loading, Page, T } from '@/components/ui';
import { buildBracket } from '@/lib/bracket';
import { managerName } from '@/lib/format';
import { useLeague, viewed } from '@/lib/league';
import { Space, useColors } from '@/lib/theme';

function BracketScreen() {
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
  const byes = b.rounds[0].filter((g) => !g.a || !g.b).length;

  return (
    <Page footnote={false}>
      {b.projected ? <T muted>If the standings hold</T> : null}
      {b.champion ? (
        <Card featured style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
          <Trophy size={34} color={c.gold} />
          <Avatar id={b.champion.team.manager} size={44} />
          <View style={{ flex: 1 }}>
            <T kind="small" color={c.onTurfMuted}>
              {season.season} champion
            </T>
            <T kind="name" color="#fff" style={{ fontSize: 26 }}>
              {managerName(managers, b.champion.team.manager, b.champion.team.name)}
            </T>
          </View>
        </Card>
      ) : null}
      <BracketRounds season={season} b={b} />
      <T kind="small" muted>
        Top {season.playoffTeams} make it{byes ? `, top ${byes === 1 ? 'seed gets a bye' : `${byes} get byes`}` : ''}. No reseeding.
      </T>
    </Page>
  );
}

export default viewed(BracketScreen);
