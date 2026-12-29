import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Button, Card, Empty, Loading, Note, Page, T } from '@/components/ui';
import { useChat } from '@/lib/chat';
import { useMe } from '@/lib/me';
import { chatWords, chatWordSet, isMissing } from '@/lib/supabase';
import { fontFor, Radius, Space, useColors, useStripes } from '@/lib/theme';

// Words nobody can post in Chat. Kept by the same people who handle reports.
export default function BlockedWords() {
  const me = useMe();
  const c = useColors();
  const stripe = useStripes();
  const chat = useChat();
  const allowed = !!me.id && chat.moderators.includes(me.id);
  const [list, setList] = useState<string[] | null>(null);
  const [word, setWord] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const failed = (e: unknown) => setMsg(isMissing(e) ? 'Run chat-tools.sql in Supabase again.' : e instanceof Error ? e.message : 'Try again in a minute.');

  const load = useCallback(async () => {
    if (!allowed) return;
    try {
      setList(await chatWords(me.passcode));
    } catch (e) {
      failed(e);
    }
  }, [allowed, me.passcode]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const change = async (w: string, on: boolean) => {
    setBusy(true);
    setMsg('');
    try {
      await chatWordSet(w, on, me.passcode);
      if (on) setWord('');
      await load();
    } catch (e) {
      failed(e);
    } finally {
      setBusy(false);
    }
  };

  if (!chat.ready) return <Page refresh={false}><Loading /></Page>;
  if (!allowed) return <Page refresh={false}><Empty title="You can’t see blocked words" /></Page>;
  return (
    <Page onRefresh={load}>
      <View style={{ gap: Space.md }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TextInput
            accessibilityLabel="Word to block"
            value={word}
            onChangeText={setWord}
            onSubmitEditing={() => word.trim() && !busy && change(word, true)}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            placeholder="Word to block"
            placeholderTextColor={c.muted}
            style={{ flex: 1, minHeight: 46, color: c.text, backgroundColor: c.surface, borderWidth: 1, borderColor: c.edge, borderRadius: Radius.md, paddingHorizontal: Space.lg, fontFamily: fontFor('body', 400), fontSize: 16 }}
          />
          <Button label="Add" onPress={() => change(word, true)} disabled={busy || !word.trim()} />
        </View>
        {msg ? <Note tone="warn">{msg}</Note> : null}
        <T kind="small" muted>
          Whole words only, so add plurals separately.
        </T>
      </View>
      {list?.length ? (
        <Card style={{ paddingVertical: 0, gap: 0 }}>
          {list.map((w, i) => (
            <View key={w} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, ...stripe(i) }}>
              <T style={{ flexShrink: 1 }}>{w}</T>
              <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${w}`} disabled={busy} hitSlop={12} onPress={() => change(w, false)}>
                <T color={c.live} style={{ fontWeight: '700' }}>
                  Delete
                </T>
              </Pressable>
            </View>
          ))}
        </Card>
      ) : list ? (
        <Empty title="No blocked words" />
      ) : msg ? null : (
        <Loading />
      )}
    </Page>
  );
}
