import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { View } from 'react-native';

import { IdentityForm } from '@/components/identity-form';
import { Button, Card, Heading, Page, Segments, T } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { disablePush } from '@/lib/push';
import { Space, useThemeMode, type AppearanceMode } from '@/lib/theme';

export default function Settings() {
  const me = useMe();
  const { managers } = useLeague();
  const { mode, setMode } = useThemeMode();
  const updated = Updates.createdAt ? Updates.createdAt.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null;

  return (
    <Page refresh={false}>
      <View style={{ gap: Space.md }}>
        <Heading title="Appearance" />
        <Segments<AppearanceMode>
          options={[
            { key: 'system', label: 'Match iPhone' },
            { key: 'light', label: 'Light' },
            { key: 'dark', label: 'Dark' },
          ]}
          value={mode}
          onChange={setMode}
        />
      </View>

      <View style={{ gap: Space.md }}>
        <Heading
          title={me.id ? `Signed in as ${managers[me.id]?.name ?? me.id}` : 'Sign in'}
          lede="Your name and the league passcode let you post in the forum, put your game first, and get notifications."
        />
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
      </View>

      <Card style={{ gap: 4 }}>
        <T kind="small" muted>
          Kyle’s 3rd Leg {Constants.expoConfig?.version ?? ''}
          {updated ? ` · updated ${updated}` : ''}
        </T>
        <T kind="small" muted>
          Data comes from the league website, which updates from ESPN every morning.
        </T>
      </Card>
    </Page>
  );
}
