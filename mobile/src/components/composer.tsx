import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { Button, Card, T } from '@/components/ui';
import { FORUM_MAX } from '@/lib/config';
import { useMe } from '@/lib/me';
import { post } from '@/lib/supabase';
import { Radius, Space, useColors } from '@/lib/theme';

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

  if (!me.id || !me.passcode) {
    return (
      <Card onPress={() => router.push('/settings')}>
        <T kind="h3">Sign in to post</T>
        <T kind="small" muted>
          Sign in once with the league passcode and your PIN, and you can post and reply from here.
        </T>
      </Card>
    );
  }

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

  return (
    <Card style={{ gap: Space.sm }}>
      <TextInput
        value={body}
        onChangeText={setBody}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        multiline
        style={{
          minHeight: 72,
          color: c.text,
          fontSize: 16,
          backgroundColor: c.row,
          borderRadius: Radius.md,
          padding: Space.md,
          textAlignVertical: 'top',
        }}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
        <T kind="small" color={n > FORUM_MAX ? c.accentText : c.muted}>
          {n}/{FORUM_MAX}
        </T>
        <T kind="small" color={c.accentText} style={{ flex: 1 }}>
          {msg}
        </T>
        <Button label={parentId ? 'Reply' : 'Post'} onPress={send} disabled={busy || !n} />
      </View>
    </Card>
  );
}
