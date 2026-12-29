import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { ChatSignIn, Composer } from '@/components/composer';
import { PostView } from '@/components/post';
import { SiteHeader } from '@/components/site-header';
import { Card, Empty, Loading, Page, T } from '@/components/ui';
import { useMe } from '@/lib/me';
import { loadThreads, type Thread } from '@/lib/supabase';
import { Space } from '@/lib/theme';

export default function Forum() {
  const me = useMe();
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
    }, [load]),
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
      ) : threads === null ? (
        <Loading />
      ) : threads.length ? (
        <View style={{ gap: Space.md }}>
          {threads.map((t) => (
            <Card key={t.id} onPress={() => router.push({ pathname: '/thread/[id]', params: { id: String(t.id) } })}>
              <PostView p={t} />
              {t.replies.length ? (
                <View style={{ paddingLeft: 50, gap: Space.sm }}>
                  {t.replies.slice(-2).map((r) => (
                    <PostView key={r.id} p={r} small />
                  ))}
                </View>
              ) : null}
              <T kind="small" style={{ paddingLeft: 50, fontWeight: '700' }}>
                {t.replies.length > 2
                  ? `View all ${t.replies.length} replies ›`
                  : 'Reply ›'}
              </T>
            </Card>
          ))}
        </View>
      ) : (
        <Empty title="No posts yet" />
      )}
    </Page>
  );
}
