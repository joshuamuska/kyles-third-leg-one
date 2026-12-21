import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Switch, View } from 'react-native';

import { ChangePin, IdentityForm } from '@/components/identity-form';
import { Avatar, Button, Card, Heading, Page, Segments, T } from '@/components/ui';
import { managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { setTickerPreview, TEST_BUILD, useTickerPreview } from '@/lib/preview';
import { disablePush } from '@/lib/push';
import { Space, useThemeMode, type AppearanceMode } from '@/lib/theme';

// My settings: once you're signed in, everything here is about you (your notifications, your PIN,
// how the app looks). Signed out, it's the sign-in form: league passcode plus your own PIN.
export default function Settings() {
  const me = useMe();
  const { managers, season } = useLeague();
  const { mode, setMode } = useThemeMode();
  const preview = useTickerPreview();
  const updated = Updates.createdAt ? Updates.createdAt.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null;
  const team = season?.teams.find((t) => t.manager === me.id);

  const appearance = (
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
  );

  return (
    <Page refresh={false}>
      {me.id ? (
        <>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: Space.lg }}>
            <Avatar id={me.id} size={64} />
            <View style={{ flex: 1 }}>
              <T kind="display" style={{ fontSize: 30 }}>
                {managerName(managers, me.id, me.id)}
              </T>
              {team ? (
                <T muted>
                  {team.name.trim()} · {team.w}-{team.l}
                  {team.t ? `-${team.t}` : ''}
                </T>
              ) : null}
            </View>
          </Card>
          <View style={{ gap: Space.md }}>
            <Heading title="Notifications" />
            <IdentityForm />
          </View>
          <ChangePin />
          {appearance}
          <Button
            kind="plain"
            label="Sign out on this phone"
            onPress={async () => {
              await disablePush();
              await me.signOut();
            }}
          />
        </>
      ) : (
        <>
          <View style={{ gap: Space.md }}>
            <Heading
              title="Sign in"
              lede="League passcode and your 6-digit PIN."
            />
            <IdentityForm />
          </View>
          {appearance}
        </>
      )}

      {TEST_BUILD ? (
        <View style={{ gap: Space.md }}>
          <Heading title="Test version" />
          <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <T style={{ fontWeight: '600' }}>Show the live ticker now</T>
              <T kind="small" muted>
                Uses this week’s scores. Off, it only shows during games.
              </T>
            </View>
            <Switch accessibilityLabel="Show the live ticker now" value={preview} onValueChange={setTickerPreview} />
          </Card>
        </View>
      ) : null}

      <Card style={{ gap: 4 }}>
        <T kind="small" muted>
          Kyle’s 3rd Leg {Constants.expoConfig?.version ?? ''}
          {updated ? ` · updated ${updated}` : ''}
        </T>
        <T kind="small" muted>
          Data comes from ESPN: every hour, and about every minute during games.
        </T>
      </Card>
    </Page>
  );
}
