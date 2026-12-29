import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Switch, View } from 'react-native';

import { ChatSettings } from '@/components/chat-settings';
import { ColorPicker } from '@/components/color-picker';
import { ChangePin, IdentityForm } from '@/components/identity-form';
import { Avatar, Button, Card, Heading, Page, Segments, T } from '@/components/ui';
import { managerName } from '@/lib/format';
import { useChat } from '@/lib/chat';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { setOffseasonPreview, setScoreDemo, setTickerPreview, TEST_BUILD, useOffseasonPreview, useScoreDemo, useTickerPreview } from '@/lib/preview';
import { disablePush } from '@/lib/push';
import { Space, useThemeMode, type AppearanceMode } from '@/lib/theme';

function TestSwitch({ label, note, value, onChange }: { label: string; note: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: '600' }}>{label}</T>
        <T kind="small" muted>
          {note}
        </T>
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} />
    </View>
  );
}

// My settings: once you're signed in, everything here is about you (your notifications, your PIN,
// how the app looks). Signed out, it's the sign-in form: league passcode plus your own PIN.
export default function Settings() {
  const me = useMe();
  const chat = useChat();
  const { managers, season } = useLeague();
  const { mode, setMode } = useThemeMode();
  const preview = useTickerPreview();
  const offseason = useOffseasonPreview();
  const demo = useScoreDemo();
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
              <T kind="name">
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
          <ColorPicker />
          <View style={{ gap: Space.md }}>
            <IdentityForm />
          </View>
          <ChangePin />
          {appearance}
          <ChatSettings />
          <Button
            kind="plain"
            label="Sign out"
            onPress={async () => {
              await disablePush();
              await me.signOut();
            }}
          />
        </>
      ) : (
        <>
          <View style={{ gap: Space.md }}>
            <Heading title="Sign in" />
            <IdentityForm />
          </View>
          {appearance}
          <ChatSettings />
        </>
      )}

      {TEST_BUILD ? (
        <View style={{ gap: Space.md }}>
          <Heading title="Test version" />
          {me.id ? (
            <Card>
              <T style={{ fontWeight: '600' }}>Chat tools</T>
              <T kind="small" muted>
                {chat.on ? 'On' : chat.problem || 'Checking…'}
              </T>
            </Card>
          ) : null}
          <Card style={{ gap: Space.lg }}>
            <TestSwitch label="Show the live ticker now" note="Off = only during games" value={preview} onChange={setTickerPreview} />
            <TestSwitch label="Fake live scores" note="Made-up points on your game card" value={demo} onChange={setScoreDemo} />
            <TestSwitch label="Show the offseason Home now" note="Plays the champion screen first" value={offseason} onChange={setOffseasonPreview} />
          </Card>
        </View>
      ) : null}

      <Card style={{ gap: 4 }}>
        <T kind="small" muted>
          Kyle’s 3rd Leg {Constants.expoConfig?.version ?? ''}
          {updated ? ` · updated ${updated}` : ''}
        </T>
        <T kind="small" muted>
          ESPN data, hourly. Every minute during games.
        </T>
      </Card>
    </Page>
  );
}
