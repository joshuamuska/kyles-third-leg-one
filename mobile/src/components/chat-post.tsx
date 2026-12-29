import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Clipboard, Modal, Pressable, ScrollView, Switch, View } from 'react-native';

import { PostView } from '@/components/post';
import { Button, Card, T } from '@/components/ui';
import { hiddenAs, isGone, useChat } from '@/lib/chat';
import { managerName } from '@/lib/format';
import { tapFirm } from '@/lib/haptics';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { REASONS } from '@/lib/supabase';
import { Radius, Space, useColors } from '@/lib/theme';
import type { ForumPost } from '@/lib/types';

const failed = (e: unknown) => Alert.alert('That didn’t work', e instanceof Error ? e.message : 'Try again in a minute.');

// "Josh", "Josh and Brett"
export const names = (list: string[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

// Stands in for a post you blocked or reported.
export function HiddenPost({ id, label }: { id: number; label: string }) {
  const chat = useChat();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.md, minHeight: 44 }}>
      <T muted>{label}</T>
      <Pressable accessibilityRole="button" accessibilityLabel={`Show: ${label}`} hitSlop={12} onPress={() => chat.show(id)}>
        <T style={{ fontWeight: '700' }}>Show</T>
      </Pressable>
    </View>
  );
}

// A post in Chat. Hold it for Reply, Copy and either Delete (yours) or Report and Block.
export function ChatPost({ p, small, onPress, onReply, onChanged }: { p: ForumPost; small?: boolean; onPress?: () => void; onReply?: () => void; onChanged: () => void }) {
  const chat = useChat();
  const [open, setOpen] = useState<'menu' | 'report' | null>(null);
  const label = hiddenAs(chat, p);
  if (label) return <HiddenPost id={p.id} label={label} />;
  if (isGone(p.body)) return <PostView p={p} small={small} />;
  const menu = () => {
    tapFirm();
    setOpen('menu');
  };
  return (
    <>
      <Pressable
        onPress={onPress}
        onLongPress={menu}
        delayLongPress={350}
        accessibilityActions={[{ name: 'options', label: 'Post options' }]}
        onAccessibilityAction={menu}
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
        <PostView p={p} small={small} />
      </Pressable>
      {open ? <PostMenu p={p} mode={open} setMode={setOpen} onReply={onReply} onChanged={onChanged} /> : null}
    </>
  );
}

// What holding a post offers: Delete on your own, Report and Block on anyone else's.
type Action = 'reply' | 'copy' | 'delete' | 'report' | 'block';
export function actionsFor(p: Pick<ForumPost, 'id' | 'author'>, meId: string | null, chat: { on: boolean; blocked: string[]; reported: number[] }, reply: boolean): Action[] {
  const list: Action[] = reply ? ['reply', 'copy'] : ['copy'];
  if (!chat.on || !meId) return list;
  if (p.author === meId) return [...list, 'delete'];
  if (!chat.reported.includes(p.id)) list.push('report');
  if (!chat.blocked.includes(p.author)) list.push('block');
  return list;
}

function PostMenu({
  p,
  mode,
  setMode,
  onReply,
  onChanged,
}: {
  p: ForumPost;
  mode: 'menu' | 'report';
  setMode: (m: 'menu' | 'report' | null) => void;
  onReply?: () => void;
  onChanged: () => void;
}) {
  const c = useColors();
  const me = useMe();
  const chat = useChat();
  const { managers } = useLeague();
  const name = managerName(managers, p.author, p.author);
  const close = () => setMode(null);

  const askDelete = () =>
    Alert.alert(p.parent_id === null ? 'Delete this post?' : 'Delete this reply?', 'This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => chat.remove(p.id).then(close).then(onChanged).catch(failed) },
    ]);
  const askBlock = () =>
    Alert.alert(`Block ${name}?`, `You won’t see his posts. He isn’t told. You can unblock him in Settings.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: () => chat.block(p.author, true).then(close).catch(failed) },
    ]);

  const all: Record<Action, { label: string; icon: SFSymbol; red?: boolean; go: () => void }> = {
    reply: { label: 'Reply', icon: 'bubble.left', go: () => (close(), onReply?.()) },
    copy: { label: 'Copy', icon: 'doc.on.doc', go: () => (Clipboard.setString(p.body), close()) },
    delete: { label: 'Delete', icon: 'trash', red: true, go: askDelete },
    report: { label: 'Report', icon: 'flag', red: true, go: () => setMode('report') },
    block: { label: `Block ${name}`, icon: 'nosign', red: true, go: askBlock },
  };
  const rows = actionsFor(p, me.id, chat, !!onReply).map((a) => all[a]);

  return (
    <Modal transparent visible animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: mode === 'menu' ? 'center' : 'flex-end' }}>
        <Pressable accessibilityLabel="Close" onPress={close} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)' }} />
        {mode === 'report' ? (
          <ReportSheet p={p} name={name} close={close} />
        ) : (
          <View style={{ padding: Space.lg, gap: 10 }} pointerEvents="box-none">
            <View style={{ backgroundColor: c.surface, borderRadius: Radius.lg, padding: Space.lg }}>
              <PostView p={p} lines={8} />
            </View>
            <View style={{ width: 250, marginLeft: 50, backgroundColor: c.surface, borderRadius: Radius.lg, overflow: 'hidden' }}>
              {rows.map((r, i) => (
                <Pressable
                  key={r.label}
                  accessibilityRole="button"
                  onPress={r.go}
                  style={({ pressed }) => ({ minHeight: 50, paddingHorizontal: Space.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: i ? 1 : 0, borderTopColor: c.line, backgroundColor: pressed ? c.row : 'transparent' })}>
                  <T color={r.red ? c.live : c.text} style={{ fontWeight: '500', fontSize: 17 }}>
                    {r.label}
                  </T>
                  <SymbolView name={r.icon} size={20} tintColor={r.red ? c.live : c.text} />
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

export function ReportSheet({ p, name, close }: { p: ForumPost; name: string; close: () => void }) {
  const c = useColors();
  const chat = useChat();
  const { managers } = useLeague();
  const [why, setWhy] = useState<string | null>(null);
  const [block, setBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const to = names(chat.moderators.map((m) => managerName(managers, m, m)));

  const send = async () => {
    if (!why) return;
    setBusy(true);
    try {
      await chat.report(p.id, why);
      if (block) await chat.block(p.author, true);
      close();
    } catch (e) {
      failed(e);
      setBusy(false);
    }
  };

  return (
    <View style={{ maxHeight: '90%', backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
      <ScrollView contentContainerStyle={{ padding: Space.xl, paddingTop: 24, paddingBottom: 38, gap: 14 }} bounces={false}>
        <View style={{ gap: 4 }}>
          <T kind="display">
            Report {name}’s {p.parent_id === null ? 'post' : 'reply'}
          </T>
          {/* Someone who handles reports will see this one, so it can't promise he isn't told. */}
          <T muted>{chat.moderators.includes(p.author) ? `Goes to ${to}.` : `Goes to ${to}. ${name} isn’t told.`}</T>
        </View>
        <Card style={{ paddingVertical: 0, gap: 0 }}>
          {REASONS.map((r, i) => (
            <Pressable
              key={r}
              accessibilityRole="radio"
              accessibilityState={{ checked: why === r }}
              onPress={() => setWhy(r)}
              style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
              <T>{r}</T>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: why === r ? 7 : 1.5, borderColor: why === r ? c.ink : c.edge }} />
            </Pressable>
          ))}
        </Card>
        {chat.blocked.includes(p.author) ? null : (
          <Card style={{ paddingVertical: Space.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <T style={{ fontWeight: '600' }}>Block {name} too</T>
            <Switch accessibilityLabel={`Block ${name} too`} value={block} onValueChange={setBlock} />
          </Card>
        )}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Button kind="plain" label="Cancel" onPress={close} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label={busy ? 'Sending…' : 'Send report'} onPress={send} disabled={busy || !why} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
