import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { Avatar, Button, Card, T } from '@/components/ui';
import { FORUM_MAX } from '@/lib/config';
import { useMe } from '@/lib/me';
import { post } from '@/lib/supabase';
import { fontFor, Space, useColors } from '@/lib/theme';

// What Chat shows when nobody's signed in on this phone.
export const ChatSignIn = () => (
  <Card onPress={() => router.push('/settings')}>
    <T kind="h3">Sign in to see Chat</T>
  </Card>
);

// New thread or reply box. Posting needs the manager name and league passcode saved in Settings.
export function Composer({
  parentId = null,
  placeholder,
  onPosted,
}: {
  parentId?: number | null;
  placeholder: string;
  onPosted: () => void;
}) {
  const me = useMe();
  const c = useColors();
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const n = [...body.trim()].length;

  if (!me.id || !me.passcode) return null; // Chat's screens show ChatSignIn instead

  const send = async () => {
    if (!n) return setMsg('Write something first.');
    if (n > FORUM_MAX) return setMsg(`Keep it under ${FORUM_MAX} characters.`);
    setBusy(true);
    setMsg('');
    try {
      await post(me.id!, body, me.passcode, parentId);
      setBody('');
      onPosted();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Couldn’t post.');
    } finally {
      setBusy(false);
    }
  };

  const near = n > FORUM_MAX * 0.8;
  return (
    <View style={{ gap: Space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
        <View style={{ marginBottom: 4 }}>
          <Avatar id={me.id} size={36} />
        </View>
        <TextInput
          value={body}
          onChangeText={setBody}
          placeholder={placeholder}
          placeholderTextColor={c.muted}
          multiline
          style={{ flex: 1, minHeight: 44, maxHeight: 180, color: c.text, backgroundColor: c.surface, borderWidth: 1, borderColor: c.edge, borderRadius: 22, paddingHorizontal: Space.lg, fontFamily: fontFor('body', 400), fontSize: 16, paddingTop: 12, paddingBottom: 10 }}
        />
        {/* The button only takes room once there's something to post. */}
        {n ? <Button label={parentId ? 'Reply' : 'Post'} onPress={send} disabled={busy} /> : null}
      </View>
      {near || msg ? (
        <View style={{ flexDirection: 'row', gap: Space.md }}>
          <T kind="small" color={c.live} style={{ flex: 1 }}>
            {msg}
          </T>
          {near ? (
            <T kind="small" color={n > FORUM_MAX ? c.live : c.muted}>
              {n}/{FORUM_MAX}
            </T>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
