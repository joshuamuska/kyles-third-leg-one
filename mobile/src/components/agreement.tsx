import { useState } from 'react';
import { Alert, Linking, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Logo, T } from '@/components/ui';
import { CHAT_RULES, PRIVACY_URL } from '@/lib/config';
import { useMe } from '@/lib/me';
import { TEST_BUILD } from '@/lib/preview';
import { disablePush } from '@/lib/push';
import { Space, useColors } from '@/lib/theme';

// What everyone agrees to, for the App Store. The rules open in an alert, since the first-launch screen
// is a sheet with nowhere to push a page. The policy isn't live yet in test builds.
export function Agreement({ start, big }: { start: string; big?: boolean }) {
  const kind = big ? 'body' : 'small';
  const link = { fontWeight: '700' as const };
  return (
    <T kind={kind} muted={!big} style={{ textAlign: big ? 'left' : 'center' }}>
      {start} to the{' '}
      <T kind={kind} style={link} accessibilityRole="link" onPress={() => Alert.alert('Chat rules', CHAT_RULES.join('\n'))}>
        Chat rules
      </T>{' '}
      and{' '}
      <T
        kind={kind}
        style={link}
        accessibilityRole="link"
        onPress={() => (TEST_BUILD ? Alert.alert('Privacy policy', 'It goes live on launch day.') : void Linking.openURL(PRIVACY_URL).catch(() => {}))}>
        Privacy policy
      </T>
      , and to league data being sent to Anthropic’s AI to write recaps.
    </T>
  );
}

// Shown once to anyone who was already signed in before the agreement existed. Signing in counts as
// agreeing, so nobody sees both. The app still works signed out, so that's the way to say no.
export function AgreeOnce() {
  const me = useMe();
  const c = useColors();
  const inset = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  if (!me.ready || !me.id || me.agreed) return null;
  const signOut = async () => {
    setBusy(true);
    await disablePush().catch(() => {});
    await me.signOut();
    setBusy(false);
  };
  return (
    <View accessibilityViewIsModal style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 10, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: Space.xl, padding: Space.xl, paddingTop: inset.top + Space.xl, paddingBottom: inset.bottom + Space.xl }}>
        <Logo size={40} />
        <T kind="title">New rules</T>
        <Agreement big start="To stay signed in, agree" />
        <View style={{ gap: Space.md, marginTop: Space.sm }}>
          <Button label="I agree" onPress={me.agree} disabled={busy} />
          <Button kind="plain" label="Sign out" onPress={signOut} disabled={busy} />
        </View>
      </ScrollView>
    </View>
  );
}
