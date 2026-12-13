import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Composer } from '@/components/composer';
import { PostView } from '@/components/post';
import { SiteHeader } from '@/components/site-header';
import { Card, Empty, Heading, Loading, Page, T } from '@/components/ui';
import { loadThreads, type Thread } from '@/lib/supabase';
import { Space, useColors } from '@/lib/theme';

export default function Forum() {
  const c = useColors();
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setThreads(await loadThreads());
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t load posts.');
    }
  }, []);

  // Reload whenever the tab is opened, so new posts show without pulling down.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <Page header={<SiteHeader active="forum" title="Chat" />} onRefresh={load}>
      <Heading big title="Forum" lede="Trash talk goes here. Anyone with the link can read it. Posting takes the league passcode." />
      <Composer placeholder="Start a thread" onPosted={load} />
      {error ? (
        <Empty title="Couldn’t load posts" body={error} />
      ) : threads === null ? (
        <Loading label="Loading posts…" />
      ) : threads.length ? (
        <View style={{ gap: Space.md }}>
          {threads.map((t) => (
            <Card key={t.id} onPress={() => router.push({ pathname: '/thread/[id]', params: { id: String(t.id) } })}>
              <PostView p={t} />
              {t.replies.length ? (
                <View style={{ paddingLeft: 46, gap: Space.sm }}>
                  {t.replies.slice(-2).map((r) => (
                    <PostView key={r.id} p={r} small />
                  ))}
                </View>
              ) : null}
              <T kind="small" color={c.accentText} style={{ paddingLeft: 46 }}>
                {t.replies.length > 2
                  ? `View all ${t.replies.length} replies ›`
                  : t.replies.length
                    ? 'Reply ›'
                    : 'Be the first to reply ›'}
              </T>
            </Card>
          ))}
        </View>
      ) : (
        <Empty title="No posts yet" body="Somebody has to start it." />
      )}
    </Page>
  );
}
