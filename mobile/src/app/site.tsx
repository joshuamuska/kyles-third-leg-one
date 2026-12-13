import { Stack, useLocalSearchParams } from 'expo-router';

import { SiteWeb } from '@/components/site-web';

// A website page (a Ledger page, the transaction log) pushed with the app's back button.
export default function SiteScreen() {
  const { path = '', title } = useLocalSearchParams<{ path?: string; title?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: title || 'League website' }} />
      <SiteWeb path={path} />
    </>
  );
}
