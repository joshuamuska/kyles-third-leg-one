import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { Composer } from '@/components/composer';
import { PostView } from '@/components/post';
import { Card, Divider, Empty, Loading, Page } from '@/components/ui';
import { loadThread, type Thread } from '@/lib/supabase';
import { Space } from '@/lib/theme';

export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [thread, setThread] = useState<Thread | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      setThread(await loadThread(Number(id)));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t load this thread.');
    } finally {
      setRefreshing(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Page onRefresh={load} refreshing={refreshing}>
        {error ? (
          <Empty title="Couldn’t load this thread" body={error} />
        ) : thread === undefined ? (
          <Loading />
        ) : thread === null ? (
          <Empty title="This thread was deleted" />
        ) : (
          <>
            <Card style={{ gap: Space.md }}>
              <PostView p={thread} />
              {thread.replies.map((r) => (
                <View key={r.id} style={{ gap: Space.md }}>
                  <Divider />
                  <PostView p={r} />
                </View>
              ))}
            </Card>
            <Composer parentId={thread.id} placeholder="Reply" onPosted={load} />
          </>
        )}
      </Page>
    </KeyboardAvoidingView>
  );
}
