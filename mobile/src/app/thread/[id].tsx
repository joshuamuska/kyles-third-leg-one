import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { ChatSignIn, Composer } from '@/components/composer';
import { PostView } from '@/components/post';
import { Card, Empty, Loading, Page } from '@/components/ui';
import { useMe } from '@/lib/me';
import { loadThread, type Thread } from '@/lib/supabase';
import { Space } from '@/lib/theme';

export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const cred = me.id ? me.passcode : '';
  const [thread, setThread] = useState<Thread | null | undefined>(undefined);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!cred) return setThread(undefined);
    try {
      setThread(await loadThread(Number(id), cred));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t load this thread.');
    }
  }, [id, cred]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (me.ready && !cred) {
    return (
      <Page refresh={false}>
        <ChatSignIn />
      </Page>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Page onRefresh={load}>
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
                <View key={r.id} style={{ paddingLeft: 50 }}>
                  <PostView p={r} small />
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
