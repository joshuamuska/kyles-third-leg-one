import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { Logo } from '@/components/ui';
import { UpdateBar } from '@/components/update-bar';
import { LeagueProvider, useLeague } from '@/lib/league';
import { MeProvider, WELCOMED_KEY, useMe } from '@/lib/me';
import { useNotificationRouting } from '@/lib/push';
import { fontFor, Palette, ThemeModeProvider, useScheme } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ fade: true, duration: 350 });

// Any screen opened directly (a notification, a link) gets Home underneath it, so there's always a
// way back into the app.
export const unstable_settings = { initialRouteName: '(tabs)' };

// Only the weights the app uses (importing the packages' index would bundle every weight).
const FONTS = {
  Inter_400Regular: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
  Inter_500Medium: require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
  Inter_600SemiBold: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
  Inter_700Bold: require('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
  Oswald_500Medium: require('@expo-google-fonts/oswald/500Medium/Oswald_500Medium.ttf'),
  Oswald_600SemiBold: require('@expo-google-fonts/oswald/600SemiBold/Oswald_600SemiBold.ttf'),
  Oswald_700Bold: require('@expo-google-fonts/oswald/700Bold/Oswald_700Bold.ttf'),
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
];

function Shell() {
  const scheme = useScheme();
  const p = Palette[scheme];
  const me = useMe();
  const league = useLeague();
  const [fontsLoaded, fontError] = useFonts(FONTS);
  const ready = me.ready && league.ready && (fontsLoaded || !!fontError);
  useNotificationRouting(ready);

  useEffect(() => {
    if (!ready) return;
    SplashScreen.hideAsync().catch(() => {});
    // First launch: ask who they are (skippable; it's only needed to post and get notifications).
    AsyncStorage.getItem(WELCOMED_KEY).then((seen) => {
      if (!seen && !me.id) router.push('/welcome');
    });
  }, [ready, me.id]);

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
          // On iPhone the logo is a plain item, so iOS doesn't draw its round button background behind it.
          ...(Platform.OS === 'ios'
            ? { unstable_headerRightItems: () => [{ type: 'custom' as const, element: <Logo size={22} />, hidesSharedBackground: true }] }
            : { headerRight: () => <View style={{ marginRight: 16 }}><Logo size={22} /></View> }),
          headerTitleStyle: { fontFamily: fontFor('display', 800), fontSize: 21, color: p.text },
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
        <Stack.Screen name="thread/[id]" options={{ title: 'Thread' }} />
        <Stack.Screen name="site" options={{ title: 'League website' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="needs" options={{ title: 'Team needs' }} />
        <Stack.Screen name="trade" options={{ title: 'Trade calculator' }} />
        <Stack.Screen name="welcome" options={{ presentation: 'modal', headerShown: false, gestureEnabled: true }} />
      </Stack>
      <UpdateBar />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemeModeProvider>
      <MeProvider>
        <LeagueProvider>
          <Shell />
        </LeagueProvider>
      </MeProvider>
    </ThemeModeProvider>
  );
}
