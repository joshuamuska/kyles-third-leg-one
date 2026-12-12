import AsyncStorage from '@react-native-async-storage/async-storage';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { LeagueProvider } from '@/lib/league';
import { MeProvider, WELCOMED_KEY, useMe } from '@/lib/me';
import { useNotificationRouting } from '@/lib/push';
import { Palette } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Shell() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const p = Palette[scheme];
  const me = useMe();
  useNotificationRouting();

  useEffect(() => {
    if (!me.ready) return;
    SplashScreen.hideAsync().catch(() => {});
    // First launch: ask who they are (skippable; it's only needed to post and get notifications).
    AsyncStorage.getItem(WELCOMED_KEY).then((seen) => {
      if (!seen && !me.id) router.push('/welcome');
    });
  }, [me.ready, me.id]);

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: { ...base.colors, primary: p.accent, background: p.bg, card: p.surface, text: p.text, border: p.line },
  };

  return (
    <ThemeProvider value={theme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal', headerTintColor: p.accent }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Back' }} />
        <Stack.Screen name="matchup/[key]" options={{ title: 'Matchup' }} />
        <Stack.Screen name="week/[week]" options={{ title: 'Week' }} />
        <Stack.Screen name="article/[week]" options={{ title: 'Weekly roundup' }} />
        <Stack.Screen name="manager/[id]" options={{ title: 'Manager' }} />
        <Stack.Screen name="thread/[id]" options={{ title: 'Thread' }} />
        <Stack.Screen name="history" options={{ title: 'League history' }} />
        <Stack.Screen name="rules" options={{ title: 'Rules' }} />
        <Stack.Screen name="site" options={{ title: 'Full website' }} />
        <Stack.Screen name="settings" options={{ title: 'You & notifications' }} />
        <Stack.Screen name="welcome" options={{ presentation: 'modal', headerShown: false, gestureEnabled: true }} />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <MeProvider>
      <LeagueProvider>
        <Shell />
      </LeagueProvider>
    </MeProvider>
  );
}
