import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { PostView } from '@/components/post';
import { Button, Card, Empty, Loading, Page, Section, T } from '@/components/ui';
import { useChat } from '@/lib/chat';
import { managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { chatHandle, chatReports, type ChatReport } from '@/lib/supabase';
import { Radius, Space, useColors, useStripes } from '@/lib/theme';

const DONE = { kept: 'Kept', removed: 'Removed', done: 'Done' };

// For the people who handle Chat reports (private.chat_moderators in supabase/chat-tools.sql).
export default function Reports() {
  const me = useMe();
  const c = useColors();
  const stripe = useStripes();
  const chat = useChat();
  const { managers } = useLeague();
  const allowed = !!me.id && chat.moderators.includes(me.id);
  const { refresh } = chat;
  const [list, setList] = useState<ChatReport[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const name = (id: string | null) => managerName(managers, id, id ?? '');

  const load = useCallback(async () => {
    if (!allowed) return;
    try {
      setList(await chatReports(me.passcode));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t load reports.');
    }
  }, [allowed, me.passcode]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const handle = async (r: ChatReport, remove: boolean) => {
    setBusy(true);
    try {
      await chatHandle(r.id, remove, me.passcode);
      await Promise.all([load(), refresh()]);
    } catch (e) {
      Alert.alert('That didn’t work', e instanceof Error ? e.message : 'Try again in a minute.');
    } finally {
      setBusy(false);
    }
  };
  const askRemove = (r: ChatReport) =>
    Alert.alert('Remove this post?', 'It will say “Post removed” for everyone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => handle(r, true) },
    ]);

  if (!chat.ready) return <Page refresh={false}><Loading /></Page>;
  if (!allowed) return <Page refresh={false}><Empty title="You can’t see reports" /></Page>;
  const waiting = list?.filter((r) => !r.outcome) ?? [];
  const handled = list?.filter((r) => r.outcome) ?? [];
  return (
    <Page onRefresh={load}>
      {error ? <Empty title="Couldn’t load reports" body={error} /> : !list ? <Loading /> : !waiting.length ? <Empty title="Nothing to review" /> : null}
      {waiting.map((r) => (
        <Card key={r.id} style={{ gap: Space.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: Space.md }}>
            <T style={{ fontWeight: '700', flexShrink: 1 }}>{r.reason}</T>
            <T muted>from {name(r.reporter)}</T>
          </View>
          {r.author && r.body && r.posted_at ? (
            <>
              <PostView p={{ author: r.author, body: r.body, created_at: r.posted_at }} />
              {r.post_id === null ? <T muted>Already deleted</T> : null}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Button kind="plain" label={r.post_id === null ? 'Dismiss' : 'Keep post'} disabled={busy} onPress={() => handle(r, false)} />
                </View>
                {r.post_id === null ? null : (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => askRemove(r)}
                    style={({ pressed }) => ({ flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, borderWidth: 1, borderColor: c.live, opacity: busy ? 0.4 : pressed ? 0.75 : 1 })}>
                    <T kind="h3" color={c.live}>
                      Remove post
                    </T>
                  </Pressable>
                )}
              </View>
            </>
          ) : (
            <Button kind="plain" label="Mark as done" disabled={busy} onPress={() => handle(r, false)} />
          )}
        </Card>
      ))}
      {handled.length ? (
        <Section title="Handled">
          <Card style={{ paddingVertical: 0, gap: 0 }}>
            {handled.map((r, i) => (
              <View key={r.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: Space.md, paddingVertical: Space.md, ...stripe(i) }}>
                <T style={{ flexShrink: 1 }}>
                  {r.reason}, {r.author ? `${name(r.author)}’s post` : name(r.reporter)}
                </T>
                <T style={{ fontWeight: '700' }}>{r.outcome ? DONE[r.outcome] : ''}</T>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
    </Page>
  );
}
