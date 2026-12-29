import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';

import { names } from '@/components/chat-post';
import { Avatar, Card, LinkRow, Section, T } from '@/components/ui';
import { useChat } from '@/lib/chat';
import { CONTACT_EMAIL, PRIVACY_URL } from '@/lib/config';
import { managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { TEST_BUILD } from '@/lib/preview';
import { chatDeleteRequest } from '@/lib/supabase';
import { useStripes } from '@/lib/theme';

const failed = (e: unknown) => Alert.alert('That didn’t work', e instanceof Error ? e.message : 'Try again in a minute.');

// Settings: reports (only for whoever handles them), Chat rules, people you've blocked, and help.
export function ChatSettings() {
  const me = useMe();
  const chat = useChat();
  const { refresh } = chat;
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  const stripe = useStripes();
  const { managers } = useLeague();
  const name = (id: string) => managerName(managers, id, id);
  const to = names(chat.moderators.map(name));
  const mod = !!me.id && chat.moderators.includes(me.id);

  const askDelete = () =>
    Alert.alert('Delete your info?', `This asks ${to} to delete your posts, picks, PIN and notification settings.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Ask', onPress: () => chatDeleteRequest(me.passcode).then(() => Alert.alert(`Sent to ${to}`)).catch(failed) },
    ]);
  const help = [
    { label: 'Contact', detail: CONTACT_EMAIL, go: () => void Linking.openURL(`mailto:${CONTACT_EMAIL}`).catch(failed) },
    ...(!TEST_BUILD ? [{ label: 'Privacy policy', go: () => void Linking.openURL(PRIVACY_URL).catch(failed) }] : []),
    ...(me.id && chat.on ? [{ label: 'Delete my info', go: askDelete }] : []),
  ] as { label: string; detail?: string; go: () => void }[];

  return (
    <>
      {me.id && chat.on ? (
        <Section title="Chat">
          <Card style={{ paddingVertical: 0, gap: 0 }}>
            {mod ? <LinkRow label="Reports" detail={chat.waiting ? `${chat.waiting} waiting` : undefined} onPress={() => router.push('/reports')} /> : null}
            {mod ? <LinkRow i={1} label="Blocked words" onPress={() => router.push('/blocked-words')} /> : null}
            <LinkRow i={mod ? 2 : 0} label="Chat rules" onPress={() => router.push('/chat-rules')} />
          </Card>
        </Section>
      ) : null}
      {me.id && chat.blocked.length ? (
        <Section title="Blocked">
          <Card style={{ paddingVertical: 0, gap: 0 }}>
            {chat.blocked.map((id, i) => (
              <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, ...stripe(i) }}>
                <Avatar id={id} size={32} />
                <T style={{ flex: 1 }}>{name(id)}</T>
                <Pressable accessibilityRole="button" accessibilityLabel={`Unblock ${name(id)}`} hitSlop={12} onPress={() => chat.block(id, false).catch(failed)}>
                  <T style={{ fontWeight: '700' }}>Unblock</T>
                </Pressable>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
      {help.length ? (
        <Section title="Help">
          <Card style={{ paddingVertical: 0, gap: 0 }}>
            {help.map((h, i) => (
              <LinkRow key={h.label} i={i} label={h.label} detail={h.detail} onPress={h.go} />
            ))}
          </Card>
        </Section>
      ) : null}
    </>
  );
}
