import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { View } from 'react-native';

import { ChangePin, IdentityForm } from '@/components/identity-form';
import { Avatar, Button, Card, Heading, Page, Segments, T } from '@/components/ui';
import { managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { disablePush } from '@/lib/push';
import { Space, useThemeMode, type AppearanceMode } from '@/lib/theme';

// My settings: once you're signed in, everything here is about you (your notifications, your PIN,
// how the app looks). Signed out, it's the sign-in form: league passcode plus your own PIN.
export default function Settings() {
  const me = useMe();
  const { managers, season } = useLeague();
  const { mode, setMode } = useThemeMode();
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
              lede="The league passcode and your own 6-digit PIN (Josh sends everyone theirs). Signing in lets you chat, make picks, see the bank, put your team first and get notifications."
            />
            <IdentityForm />
          </View>
          {appearance}
        </>
      )}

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
