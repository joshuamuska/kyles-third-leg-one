import { router } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Pressable, View } from 'react-native';

import { AllTimeStandings } from '@/components/all-time';
import { SiteHeader } from '@/components/site-header';
import { TrophyPicture } from '@/components/trophy';
import { Avatar, Card, Page, T } from '@/components/ui';
import { managerName } from '@/lib/format';
import { useAllHistory } from '@/lib/history';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { Radius, Space, useColors, useStripes } from '@/lib/theme';

const LEDGER: [string, string][] = [
  ['Versus', 'ledger/versus'],
  ['Rivalries', 'ledger/rivalries'],
  ['Trophies', 'ledger/trophies'],
  ['Records', 'ledger/records'],
];
const TILES: [string, SFSymbol, string][] = [
  ['Seasons', 'calendar', '/seasons'],
  ['Managers', 'person.2', '/managers'],
  ['Draft recap', 'chart.bar', '/draft'],
  ['Rules', 'doc.text', '/rules'],
];

// Whoever won the last finished season, in gold.
function ReigningChamp() {
  const { managers } = useLeague();
  const c = useColors();
  const wins = useAllHistory()
    .filter((r) => r.place === 1)
    .sort((a, b) => b.year - a.year);
  const champ = wins[0];
  if (!champ) return null;
  // Titles in a row, counting back from the latest.
  let run = 1;
  while (wins[run] && wins[run].id === champ.id && wins[run].year === champ.year - run) run++;
  const line =
    run === 1 ? `${champ.team}, ${champ.year}` : run === 2 ? `Back-to-back, ${champ.year - 1} and ${champ.year}` : `${run} in a row, ${champ.year - run + 1}–${champ.year}`;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/seasons', params: { year: String(champ.year) } })}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        padding: Space.lg,
        borderRadius: 20,
        borderWidth: 1.5,
        borderColor: c.goldLine,
        backgroundColor: c.goldSoft,
        opacity: pressed ? 0.8 : 1,
      })}>
      <Avatar id={champ.id} size={50} ring={c.gold} />
      <View style={{ flex: 1 }}>
        <T kind="kicker" color={c.champ}>
          Reigning champ
        </T>
        <T kind="name">{managerName(managers, champ.id, champ.id)}</T>
        <T kind="small" color={c.champ} numberOfLines={2}>
          {line}
        </T>
      </View>
      <View style={{ marginVertical: -8 }}>
        <TrophyPicture art="gold" width={62} />
      </View>
    </Pressable>
  );
}

// The League tab: the champ, the Ledger, the league's history, and everything else.
export default function League() {
  const me = useMe();
  const c = useColors();
  const stripe = useStripes();
  const go = (path: string) => () => router.push(path as never);
  const rows: [string, SFSymbol, string, string?][] = [
    ['League bank', 'creditcard', '/bank'],
    ['League website', 'globe', '/site'],
    ['Settings', 'gearshape', '/settings', me.id ? undefined : 'Sign in'],
  ];
  return (
    <Page header={<SiteHeader active="league" title="League" />} footnote contentStyle={{ gap: Space.xl }}>
      <ReigningChamp />

      <Card featured style={{ padding: 18, gap: 14, borderRadius: 20 }}>
        <Pressable accessibilityRole="button" onPress={go('/ledger')} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
          <SymbolView name="book.closed" size={24} tintColor={c.onTurf} fallback={<T color={c.onTurf}>▤</T>} />
          <T kind="name" color={c.onTurf} style={{ flex: 1 }}>
            The Ledger
          </T>
          <T color={c.onTurfMuted}>›</T>
        </Pressable>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {LEDGER.map(([title, path]) => (
            <Pressable
              key={path}
              accessibilityRole="button"
              onPress={() => (title === 'Trophies' ? router.push('/trophies') : router.push({ pathname: '/site', params: { path, title } }))}
              style={({ pressed }) => ({
                flexGrow: 1,
                flexBasis: '45%',
                height: 44,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(255,255,255,0.13)',
                opacity: pressed ? 0.6 : 1,
              })}>
              <T color={c.onTurf} style={{ fontWeight: '600', fontSize: 14 }}>
                {title}
              </T>
            </Pressable>
          ))}
        </View>
      </Card>

      <Card onPress={go('/analytics')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <SymbolView name="chart.line.uptrend.xyaxis" size={26} tintColor={c.text} fallback={<View style={{ width: 26 }} />} />
        <View style={{ flex: 1 }}>
          <T style={{ fontWeight: '700', fontSize: 16.5 }}>Analytics</T>
        </View>
        <T muted>›</T>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {TILES.map(([title, icon, path]) => (
          <Card key={path} onPress={go(path)} style={{ flexGrow: 1, flexBasis: '45%', minHeight: 112, justifyContent: 'space-between', backgroundColor: c.alt, borderRadius: Radius.lg }}>
            <SymbolView name={icon} size={26} tintColor={c.text} fallback={<View style={{ height: 26 }} />} />
            <T style={{ fontWeight: '700', fontSize: 16.5 }}>{title}</T>
          </Card>
        ))}
      </View>

      <Card style={{ gap: 0, paddingVertical: 0 }}>
        {rows.map(([title, icon, path, detail], i) => (
            <Pressable
              key={path}
              accessibilityRole="button"
              onPress={go(path)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: Space.lg, ...stripe(i), opacity: pressed ? 0.6 : 1 })}>
              <SymbolView name={icon} size={21} tintColor={c.text} fallback={<View style={{ width: 21 }} />} />
              <T style={{ flex: 1, fontWeight: '600', fontSize: 15.5 }}>{title}</T>
              {detail ? (
                <T kind="small" muted>
                  {detail}
                </T>
              ) : null}
              <T muted>›</T>
            </Pressable>
        ))}
      </Card>

      <AllTimeStandings />
    </Page>
  );
}
