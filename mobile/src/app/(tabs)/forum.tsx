import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { ChatPost, HiddenPost } from '@/components/chat-post';
import { ChatSignIn, Composer } from '@/components/composer';
import { SiteHeader } from '@/components/site-header';
import { Card, Empty, Loading, Page, T } from '@/components/ui';
import { hiddenAs, useChat } from '@/lib/chat';
import { useMe } from '@/lib/me';
import { loadThreads, type Thread } from '@/lib/supabase';
import { Space } from '@/lib/theme';

export default function Forum() {
  const me = useMe();
  const chat = useChat();
  const { refresh } = chat;
  const cred = me.id ? me.passcode : '';
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!cred) return setThreads(null); // signed out: nothing from Chat stays on screen
    try {
      setThreads(await loadThreads(cred));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t load posts.');
    }
  }, [cred]);

  // Reload whenever the tab is opened, so new posts show without pulling down.
  useFocusEffect(
    useCallback(() => {
      load();
      refresh();
    }, [load, refresh]),
  );

  if (me.ready && !cred) {
    return (
      <Page header={<SiteHeader active="forum" title="Chat" />} refresh={false}>
        <ChatSignIn />
      </Page>
    );
  }

  return (
    <Page header={<SiteHeader active="forum" title="Chat" />} onRefresh={load}>
      <Composer placeholder="Start a thread" onPosted={load} />
      {error ? (
        <Empty title="Couldn’t load posts" body={error} />
      ) : threads === null || !chat.ready ? (
        <Loading />
      ) : threads.length ? (
        <View style={{ gap: Space.md }}>
          {threads.map((t) => {
            const open = () => router.push({ pathname: '/thread/[id]', params: { id: String(t.id) } });
            const hidden = hiddenAs(chat, t);
            if (hidden) {
              return (
                <Card key={t.id} style={{ paddingVertical: Space.sm }}>
                  <HiddenPost id={t.id} label={hidden} />
                </Card>
              );
            }
            return (
              <Card key={t.id} onPress={open}>
                <ChatPost p={t} onPress={open} onReply={open} onChanged={load} />
                {t.replies.length ? (
                  <View style={{ paddingLeft: 50, gap: Space.sm }}>
                    {t.replies.slice(-2).map((r) => (
                      <ChatPost key={r.id} p={r} small onPress={open} onReply={open} onChanged={load} />
                    ))}
                  </View>
                ) : null}
                <T kind="small" style={{ paddingLeft: 50, fontWeight: '700' }}>
                  {t.replies.length > 2 ? `View all ${t.replies.length} replies ›` : 'Reply ›'}
                </T>
              </Card>
            );
          })}
        </View>
      ) : (
        <Empty title="No posts yet" />
      )}
    </Page>
  );
}
