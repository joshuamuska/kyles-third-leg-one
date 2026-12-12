import Constants from 'expo-constants';

import { IdentityForm } from '@/components/identity-form';
import { Button, Page, T } from '@/components/ui';
import { useMe } from '@/lib/me';
import { disablePush } from '@/lib/push';

export default function Settings() {
  const me = useMe();
  return (
    <Page refresh={false}>
      <IdentityForm />
      {me.id ? (
        <Button
          kind="plain"
          label="Sign out on this phone"
          onPress={async () => {
            await disablePush();
            await me.signOut();
          }}
        />
      ) : null}
      <T kind="small" muted style={{ textAlign: 'center' }}>
        Kyle’s 3rd Leg {Constants.expoConfig?.version ?? ''}
      </T>
    </Page>
  );
}
