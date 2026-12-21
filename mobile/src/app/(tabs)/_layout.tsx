import { BottomTabBar, Tabs } from 'expo-router/js-tabs';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Text, View } from 'react-native';

import { Ticker } from '@/components/ticker';
import { fontFor, useColors } from '@/lib/theme';

// Five tabs along the bottom, like a normal iPhone app. Everything else on the website has a home
// under one of them: Season holds the weekly roundups, power rankings and rosters; League holds the
// history, managers, the Ledger and the rules.
const TABS: { name: string; title: string; icon: SFSymbol; fallback: string }[] = [
  { name: 'index', title: 'Home', icon: 'house.fill', fallback: '⌂' },
  { name: 'team', title: 'My team', icon: 'person.crop.circle.fill', fallback: '☺' },
  { name: 'live', title: 'Season', icon: 'football.fill', fallback: '🏈' },
  { name: 'league', title: 'League', icon: 'trophy.fill', fallback: '★' },
  { name: 'forum', title: 'Chat', icon: 'bubble.left.and.bubble.right.fill', fallback: '✉' },
];

export default function TabLayout() {
  const c = useColors();
  return (
    <Tabs
      tabBar={(props) => (
        <View>
          <Ticker />
          <BottomTabBar {...props} />
        </View>
      )}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.ink,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.line },
        tabBarLabelStyle: { fontFamily: fontFor('body', 600), fontSize: 11 },
      }}>
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color }) => (
              <SymbolView name={t.icon} size={24} tintColor={color} fallback={<Text style={{ color, fontSize: 20 }}>{t.fallback}</Text>} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
