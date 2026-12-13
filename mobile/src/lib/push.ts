import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router, useRootNavigationState } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { registerPush, unregisterPush, type PushPrefs } from '@/lib/supabase';

// Push notifications go through Expo's push service. The phone gets an Expo push token, and the app
// saves it in Supabase with the manager's name and what they want to hear about. Two senders use it:
//  - the daily ESPN workflow (scripts/notify.py) when a weekly roundup or a week of recaps is published
//  - the database itself (supabase/push.sql) when someone posts in the forum
// Every notification carries data.url, an app route such as /article/13, opened when it's tapped.

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const PREFS_KEY = 'push-prefs';
const TOKEN_KEY = 'push-token';
export const DEFAULT_PREFS: PushPrefs = { recaps: true, forum: true };

export async function loadPrefs(): Promise<PushPrefs> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

function projectId(): string | undefined {
  return Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

export type PushResult = { ok: true } | { ok: false; reason: string };

// Asks iOS for permission (only the first time shows a prompt), then saves the token and preferences.
export async function enablePush(manager: string, passcode: string, prefs: PushPrefs): Promise<PushResult> {
  await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs)).catch(() => {});
  if (Platform.OS === 'web') return { ok: false, reason: 'Notifications only work in the iPhone app.' };
  if (!Device.isDevice) return { ok: false, reason: 'Notifications need a real iPhone, not the simulator.' };
  const id = projectId();
  if (!id) return { ok: false, reason: 'This build is missing its EAS project ID (run eas init, then rebuild).' };

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return { ok: false, reason: 'Notifications are off. Turn them on in Settings > Kyle’s 3rd Leg.' };

  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
    await registerPush(token, manager, passcode, prefs);
    await AsyncStorage.setItem(TOKEN_KEY, token);
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : 'Couldn’t turn on notifications.' };
  }
}

export async function disablePush() {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (token) await unregisterPush(token).catch(() => {});
  await AsyncStorage.removeItem(TOKEN_KEY);
}

// Opens the screen a tapped notification points at, including one that launched the app.
// (Notifications don't exist in the web preview, so there it does nothing.)
export const useNotificationRouting: (ready: boolean) => void = Platform.OS === 'web' ? () => {} : useNotificationRoutingNative;

function useNotificationRoutingNative(ready: boolean) {
  const last = Notifications.useLastNotificationResponse();
  // A tap that launches the app arrives before the screens exist. Navigating then left the thread
  // as the only screen, with no way back, so wait until the app has drawn its tabs.
  const navReady = !!useRootNavigationState()?.key;
  useEffect(() => {
    if (!ready || !navReady) return;
    if (!last || last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const url = last.notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) {
      // A notification that launches the app would otherwise open its screen with nothing behind
      // it (no back button). Put Home underneath first, then open the screen on top.
      if (!router.canGoBack()) router.navigate('/');
      // Typed routes can't know a URL built on the server, so it's passed through as a plain href.
      setTimeout(() => router.push(url as never), 50);
    }
    Notifications.clearLastNotificationResponse();
  }, [last, ready, navReady]);
}
