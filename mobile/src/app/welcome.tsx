import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { IdentityForm } from '@/components/identity-form';
import { Button, Page, T } from '@/components/ui';
import { WELCOMED_KEY } from '@/lib/me';
import { useColors } from '@/lib/theme';

// Shown once, on first launch. Everything except posting and notifications works without it.
export default function Welcome() {
  const c = useColors();
  useEffect(() => {
    AsyncStorage.setItem(WELCOMED_KEY, '1').catch(() => {});
  }, []);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <Page kicker="Welcome to" title="Kyle's 3rd Leg" refresh={false} contentStyle={{ paddingTop: 48 }}>
      <T muted>
        Scores, recaps, power rankings and the forum, straight from the league site. Tell it who you are so your game
        shows first and you can post.
      </T>
      <IdentityForm doneLabel="Let's go" onDone={close} />
      <Button kind="plain" label="Skip for now" onPress={close} />
      <T kind="small" muted style={{ textAlign: 'center' }} color={c.muted}>
        You can change this any time under League › You & notifications.
      </T>
    </Page>
  );
}
