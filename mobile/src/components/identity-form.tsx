import { useEffect, useState } from 'react';
import { Alert, Linking, Switch, TextInput, View } from 'react-native';

import { Button, Card, Note, T } from '@/components/ui';
import { CHAT_RULES, PRIVACY_URL } from '@/lib/config';
import { useMe } from '@/lib/me';
import { TEST_BUILD } from '@/lib/preview';
import { DEFAULT_PREFS, disablePush, enablePush, loadPrefs } from '@/lib/push';
import { changePin, credential, memberSignIn, type PushPrefs } from '@/lib/supabase';
import { fontFor, Radius, Space, useColors } from '@/lib/theme';

function useInputStyle() {
  const c = useColors();
  return {
    color: c.text,
    fontFamily: fontFor('body', 400),
    fontSize: 16,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: Radius.md,
    padding: Space.md,
  } as const;
}

function NotificationSwitches({ prefs, setPrefs }: { prefs: PushPrefs; setPrefs: (f: (p: PushPrefs) => PushPrefs) => void }) {
  return (
    <Card style={{ gap: Space.md }}>
      <T kind="h3">Notifications</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
        <View style={{ flex: 1 }}>
          <T>Recaps, roundups & lineup alerts</T>
        </View>
        <Switch value={prefs.recaps} onValueChange={(v) => setPrefs((p) => ({ ...p, recaps: v }))} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
        <View style={{ flex: 1 }}>
          <T>Chat</T>
        </View>
        <Switch value={prefs.forum} onValueChange={(v) => setPrefs((p) => ({ ...p, forum: v }))} />
      </View>
    </Card>
  );
}

async function applyPush(id: string, cred: string, prefs: PushPrefs): Promise<string | null> {
  if (prefs.recaps || prefs.forum) {
    const r = await enablePush(id, cred, prefs);
    return r.ok ? null : `Notifications aren't on: ${r.reason}`;
  }
  await disablePush();
  return null;
}

// Signed out: the league passcode and your own PIN (Josh texts everyone theirs). The PIN says who
// you are, so there's no list of names to pick from. Signed in: just your notification choices.
// Used by the first-launch welcome screen and by Settings.
export function IdentityForm({ onDone, doneLabel }: { onDone?: () => void; doneLabel?: string }) {
  const me = useMe();
  const c = useColors();
  const input = useInputStyle();
  const [pass, setPass] = useState('');
  const [pin, setPin] = useState('');
  const [prefs, setPrefs] = useState<PushPrefs>(DEFAULT_PREFS);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    loadPrefs().then(setPrefs);
  }, []);

  const signIn = async () => {
    if (!pass) return setMsg('Enter the league passcode.');
    if (!/^\d{6}$/.test(pin)) return setMsg('Your PIN is 6 digits.');
    setBusy(true);
    setMsg('');
    try {
      const cred = credential(pass, pin);
      const id = await memberSignIn(cred);
      await me.save(id, cred);
      const note = await applyPush(id, cred, prefs);
      if (note) setMsg(`Signed in. ${note}`);
      onDone?.();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Couldn’t sign in.');
    } finally {
      setBusy(false);
    }
  };

  const savePrefs = async () => {
    if (!me.id) return;
    setBusy(true);
    setMsg('');
    try {
      setMsg((await applyPush(me.id, me.passcode, prefs)) ?? 'Saved.');
      onDone?.();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Couldn’t save.');
    } finally {
      setBusy(false);
    }
  };

  if (me.id) {
    return (
      <View style={{ gap: Space.lg }}>
        <NotificationSwitches prefs={prefs} setPrefs={setPrefs} />
        {msg ? <Note tone={msg === 'Saved.' ? undefined : 'warn'}>{msg}</Note> : null}
        <Button label={busy ? 'Saving…' : (doneLabel ?? 'Save notifications')} onPress={savePrefs} disabled={busy} />
      </View>
    );
  }

  return (
    <View style={{ gap: Space.lg }}>
      <View style={{ gap: Space.sm }}>
        <T kind="h3">League passcode</T>
        <TextInput
          value={pass}
          onChangeText={setPass}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="password"
          placeholder="League passcode"
          placeholderTextColor={c.muted}
          style={input}
        />
      </View>
      <View style={{ gap: Space.sm }}>
        <T kind="h3">Your PIN</T>
        <TextInput
          value={pin}
          onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 6))}
          secureTextEntry
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          maxLength={6}
          placeholder="6 digits"
          placeholderTextColor={c.muted}
          style={input}
        />
      </View>
      <NotificationSwitches prefs={prefs} setPrefs={setPrefs} />
      {msg ? <Note tone="warn">{msg}</Note> : null}
      <Button label={busy ? 'Signing in…' : (doneLabel ?? 'Sign in')} onPress={signIn} disabled={busy} />
      <Agreement />
    </View>
  );
}

// The App Store needs this before anyone signs in. The rules open in an alert, since the first-launch
// screen is a sheet with nowhere to push a page. The policy isn't live yet in test builds.
function Agreement() {
  const link = { fontWeight: '700' as const };
  return (
    <T kind="small" muted style={{ textAlign: 'center' }}>
      By signing in, you agree to the{' '}
      <T kind="small" style={link} accessibilityRole="link" onPress={() => Alert.alert('Chat rules', CHAT_RULES.join('\n'))}>
        Chat rules
      </T>{' '}
      and{' '}
      <T
        kind="small"
        style={link}
        accessibilityRole="link"
        onPress={() => (TEST_BUILD ? Alert.alert('Privacy policy', 'It goes live on launch day.') : void Linking.openURL(PRIVACY_URL).catch(() => {}))}>
        Privacy policy
      </T>
      , and to league data being sent to Anthropic’s AI to write recaps.
    </T>
  );
}

// Change your PIN to one you'll remember. The new credential replaces the saved one.
export function ChangePin() {
  const me = useMe();
  const input = useInputStyle();
  const c = useColors();
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!me.id) return null;
  const pass = me.passcode.replace(/#\d{6}$/, '');

  const save = async () => {
    if (!/^\d{6}$/.test(pin)) return setMsg('A PIN is 6 digits.');
    if (pin !== again) return setMsg('The two PINs don’t match.');
    setBusy(true);
    setMsg('');
    try {
      await changePin(me.passcode, pin);
      await me.save(me.id!, credential(pass, pin));
      setPin('');
      setAgain('');
      setMsg('PIN changed. Use the new one on the website’s chat too.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Couldn’t change it.');
    } finally {
      setBusy(false);
    }
  };

  const field = (value: string, set: (s: string) => void, placeholder: string) => (
    <TextInput
      value={value}
      onChangeText={(t) => set(t.replace(/\D/g, '').slice(0, 6))}
      secureTextEntry
      keyboardType="number-pad"
      maxLength={6}
      placeholder={placeholder}
      placeholderTextColor={c.muted}
      style={input}
    />
  );
  return (
    <Card style={{ gap: Space.md }}>
      <T kind="h3">Change your PIN</T>
      {field(pin, setPin, 'New 6-digit PIN')}
      {field(again, setAgain, 'Same PIN again')}
      {msg ? <Note tone={msg.startsWith('PIN changed') ? undefined : 'warn'}>{msg}</Note> : null}
      <Button kind="plain" label={busy ? 'Saving…' : 'Change PIN'} onPress={save} disabled={busy} />
    </Card>
  );
}
