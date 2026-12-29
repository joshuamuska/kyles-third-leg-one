import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';

import { AgreeOnce } from '@/components/agreement';
import { Intro } from '@/components/intro';
import { SettingsLogo } from '@/components/site-header';
import { UpdateBar } from '@/components/update-bar';
import { ChatProvider } from '@/lib/chat';
import { LeagueProvider, useLeague } from '@/lib/league';
import { MeProvider, WELCOMED_KEY, useMe } from '@/lib/me';
import { useNotificationRouting } from '@/lib/push';
import { fontFor, Palette, ThemeModeProvider, useScheme } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ fade: false }); // Intro takes over with the same picture

// Any screen opened directly (a notification, a link) gets Home underneath it, so there's always a
// way back into the app.
export const unstable_settings = { initialRouteName: '(tabs)' };

// Only the weights the app uses (importing the packages' index would bundle every weight).
const FONTS = {
  Inter_400Regular: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
  Inter_500Medium: require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
  Inter_600SemiBold: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
  Inter_700Bold: require('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
  BricolageGrotesque_500Medium: require('@expo-google-fonts/bricolage-grotesque/500Medium/BricolageGrotesque_500Medium.ttf'),
  BricolageGrotesque_600SemiBold: require('@expo-google-fonts/bricolage-grotesque/600SemiBold/BricolageGrotesque_600SemiBold.ttf'),
  BricolageGrotesque_700Bold: require('@expo-google-fonts/bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf'),
};

// The five tabs live in (tabs); everything else slides in on top with a back button.
const PAGES: [string, string][] = [
  ['articles', 'Weekly roundups'],
  ['rankings', 'Power rankings'],
  ['rosters', 'Rosters'],
  ['seasons', 'Seasons'],
  ['managers', 'Managers'],
  ['ledger', 'The Ledger'],
  ['rules', 'Rules'],
  ['pickem', 'Pick’em'],
  ['draft', 'Draft'],
  ['bank', 'League bank'],
  ['bracket', 'Playoffs'],
  ['analytics', 'Analytics'],
  ['trophies', 'Trophies'],
  ['reports', 'Reports'],
  ['blocked-words', 'Blocked words'],
  ['chat-rules', 'Chat rules'],
];

function Shell({ introDone, onReady }: { introDone: boolean; onReady: () => void }) {
  const scheme = useScheme();
  const p = Palette[scheme];
  const me = useMe();
  const league = useLeague();
  const [fontsLoaded, fontError] = useFonts(FONTS);
  const ready = me.ready && league.ready && (fontsLoaded || !!fontError);
  useNotificationRouting(ready);

  useEffect(() => {
    if (ready) onReady();
  }, [ready, onReady]);

  useEffect(() => {
    if (!ready || !introDone) return;
    // First launch: ask who they are (skippable; it's only needed to post and get notifications).
    AsyncStorage.getItem(WELCOMED_KEY).then((seen) => {
      if (!seen && !me.id) router.push('/welcome');
    });
  }, [ready, introDone, me.id]);

  if (!ready) return null;

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: { ...base.colors, primary: p.ink, background: p.bg, card: p.surface, text: p.text, border: p.line },
  };

  return (
    <ThemeProvider value={theme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          headerStyle: { backgroundColor: p.bg },
          headerTintColor: p.text,
          // Without this, iOS picks the clock's color from the phone's setting, not the app's.
          statusBarStyle: scheme === 'dark' ? 'light' : 'dark',
          // The logo opens Settings. iPhones with iOS 26 draw their own round button behind it.
          headerRight: () => <SettingsLogo plain />,
          headerTitleStyle: { fontFamily: fontFor('display', 700), fontSize: 18.5, color: p.text },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: p.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Back' }} />
        {PAGES.map(([name, title]) => (
          <Stack.Screen key={name} name={name} options={{ title }} />
        ))}
        <Stack.Screen name="matchup/[key]" options={{ title: 'Matchup' }} />
        <Stack.Screen name="week/[week]" options={{ headerShown: false }} />
        <Stack.Screen name="article/[week]" options={{ title: 'Roundup' }} />
        <Stack.Screen name="manager/[id]" options={{ title: 'Manager' }} />
        <Stack.Screen name="review" options={{ title: 'Season' }} />
        <Stack.Screen name="player/[id]" options={{ title: 'Player' }} />
        <Stack.Screen name="thread/[id]" options={{ title: 'Thread' }} />
        <Stack.Screen name="site" options={{ title: 'League website' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings', headerRight: undefined }} />
        <Stack.Screen name="preview" options={{ title: 'Preview' }} />
        <Stack.Screen name="needs" options={{ title: 'Team needs' }} />
        <Stack.Screen name="trade" options={{ title: 'Trade calculator' }} />
        <Stack.Screen name="welcome" options={{ presentation: 'modal', headerShown: false, gestureEnabled: true }} />
      </Stack>
      <AgreeOnce />
      <UpdateBar />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const onDone = useCallback(() => setIntroDone(true), []);
  return (
    <ThemeModeProvider>
      <MeProvider>
        <LeagueProvider>
          <ChatProvider>
            <Shell introDone={introDone} onReady={onReady} />
          </ChatProvider>
          <Intro ready={ready} onDone={onDone} />
        </LeagueProvider>
      </MeProvider>
    </ThemeModeProvider>
  );
}
