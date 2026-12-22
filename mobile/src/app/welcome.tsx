import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { IdentityForm } from '@/components/identity-form';
import { Button, Page } from '@/components/ui';
import { WELCOMED_KEY } from '@/lib/me';

// Shown once, on first launch. Everything except posting and notifications works without it.
export default function Welcome() {
  useEffect(() => {
    AsyncStorage.setItem(WELCOMED_KEY, '1').catch(() => {});
  }, []);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <Page title="Kyle's 3rd Leg" refresh={false} contentStyle={{ paddingTop: 48 }}>
      <IdentityForm doneLabel="Sign in" onDone={close} />
      <Button kind="plain" label="Skip for now" onPress={close} />
    </Page>
  );
}
