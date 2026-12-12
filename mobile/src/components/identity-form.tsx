import { useEffect, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';

import { Avatar, Button, Card, Note, T } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { DEFAULT_PREFS, disablePush, enablePush, loadPrefs } from '@/lib/push';
import { checkPasscode, type PushPrefs } from '@/lib/supabase';
import { Radius, Space, useColors } from '@/lib/theme';

// Pick your manager, enter the league passcode, choose notifications. Used by the first-launch
// welcome screen and by Settings.
export function IdentityForm({ onDone, doneLabel = 'Save' }: { onDone?: () => void; doneLabel?: string }) {
  const { managers } = useLeague();
  const me = useMe();
  const c = useColors();
  const [id, setId] = useState<string | null>(me.id);
  const [pass, setPass] = useState(me.passcode);
  const [prefs, setPrefs] = useState<PushPrefs>(DEFAULT_PREFS);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    loadPrefs().then(setPrefs);
  }, []);

  const active = Object.entries(managers).filter(([, m]) => m.status !== 'former');

  const save = async () => {
    if (!id) return setMsg('Pick your name.');
    if (!pass) return setMsg('Enter the league passcode.');
    setBusy(true);
    setMsg('');
    try {
      let ok = true;
      try {
        ok = await checkPasscode(pass);
      } catch (e) {
        // Before supabase/push.sql is run the check doesn't exist yet; the forum still checks on post.
        if (!(e instanceof Error && /function|schema cache/i.test(e.message))) throw e;
      }
      if (!ok) {
        setMsg('Wrong passcode.');
        return;
      }
      await me.save(id, pass);
      if (prefs.recaps || prefs.forum) {
        const r = await enablePush(id, pass, prefs);
        if (!r.ok) {
          setMsg(`Saved. Notifications aren't on: ${r.reason}`);
          return;
        }
      } else {
        await disablePush();
      }
      onDone?.();
      setMsg('Saved.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Couldn’t save.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: Space.lg }}>
      <View style={{ gap: Space.sm }}>
        <T kind="h3">Who are you?</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
          {active.map(([mid, m]) => {
            const on = mid === id;
            return (
              <Pressable
                key={mid}
                onPress={() => setId(mid)}
                style={{
                  width: '30%',
                  flexGrow: 1,
                  alignItems: 'center',
                  gap: 4,
                  padding: Space.sm,
                  borderRadius: Radius.md,
                  borderWidth: 2,
                  borderColor: on ? c.accent : c.line,
                  backgroundColor: c.surface,
                }}>
                <Avatar id={mid} size={40} />
                <T kind="small" style={{ fontWeight: on ? '800' : '500' }}>
                  {m.name}
                </T>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: Space.sm }}>
        <T kind="h3">League passcode</T>
        <TextInput
          value={pass}
          onChangeText={setPass}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="password"
          placeholder="Same one the website's forum uses"
          placeholderTextColor={c.muted}
          style={{
            color: c.text,
            fontSize: 16,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.line,
            borderRadius: Radius.md,
            padding: Space.md,
          }}
        />
      </View>

      <Card style={{ gap: Space.md }}>
        <T kind="h3">Notifications</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
          <View style={{ flex: 1 }}>
            <T>Recaps & weekly roundup</T>
            <T kind="small" muted>
              When a week’s recaps or the power rankings article are published
            </T>
          </View>
          <Switch value={prefs.recaps} onValueChange={(v) => setPrefs((p) => ({ ...p, recaps: v }))} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
          <View style={{ flex: 1 }}>
            <T>Forum posts</T>
            <T kind="small" muted>
              New threads and replies from the rest of the league
            </T>
          </View>
          <Switch value={prefs.forum} onValueChange={(v) => setPrefs((p) => ({ ...p, forum: v }))} />
        </View>
      </Card>

      {msg ? <Note tone={msg === 'Saved.' ? undefined : 'warn'}>{msg}</Note> : null}
      <Button label={busy ? 'Saving…' : doneLabel} onPress={save} disabled={busy} />
    </View>
  );
}
