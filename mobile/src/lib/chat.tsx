import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useMe } from '@/lib/me';
import { chatBlock, chatDelete, chatMine, chatReport, isMissing, type ChatMine } from '@/lib/supabase';

// Reports and blocks (supabase/chat-tools.sql), shared by Chat, Settings and Reports. The database
// keeps them, so they follow you to a new phone. The last copy is saved here too: if it can't be
// reached, people you've blocked stay hidden.
const EMPTY: ChatMine = { blocked: [], reported: [], moderators: [], waiting: 0 };
type Chat = ChatMine & {
  on: boolean; // chat-tools.sql has been run
  problem: string; // why not, for the test version's Settings
  ready: boolean;
  shown: number[]; // hidden posts you tapped Show on, until the app closes
  show: (id: number) => void;
  refresh: () => Promise<void>;
  block: (id: string, on: boolean) => Promise<void>;
  report: (post: number, reason: string) => Promise<void>;
  remove: (post: number) => Promise<void>; // your own
};
const nothing = async () => {};
export const ChatCtx = createContext<Chat>({ ...EMPTY, on: false, problem: '', ready: true, shown: [], show: () => {}, refresh: nothing, block: nothing, report: nothing, remove: nothing });
export const useChat = () => useContext(ChatCtx);

export function ChatProvider({ children }: { children: ReactNode }) {
  const me = useMe();
  const cred = me.id ? me.passcode : '';
  const key = `chat-mine-${me.id}`;
  const [state, setState] = useState<{ cred: string; on: boolean; problem?: string; mine: ChatMine } | null>(null);
  const [shown, setShown] = useState<number[]>([]);

  const refresh = useCallback(async () => {
    if (!cred) return;
    try {
      const mine = await chatMine(cred);
      setState({ cred, on: true, mine });
      AsyncStorage.setItem(key, JSON.stringify(mine)).catch(() => {});
    } catch (e) {
      const saved = isMissing(e) ? null : await AsyncStorage.getItem(key).catch(() => null);
      const problem = isMissing(e) ? 'Not set up yet. Run chat-tools.sql in Supabase.' : e instanceof Error ? e.message : 'Couldn’t load.';
      setState((s) => (s?.cred === cred && !isMissing(e) ? s : { cred, on: !!saved, problem, mine: saved ? { ...EMPTY, ...JSON.parse(saved) } : EMPTY }));
    }
  }, [cred, key]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const value = useMemo<Chat>(() => {
    const now = state?.cred === cred ? state : null; // never one person's blocks for another
    return {
      ...(now?.mine ?? EMPTY),
      on: !!now?.on,
      problem: now?.problem ?? '',
      ready: !cred || !!now,
      shown,
      show: (id) => setShown((l) => [...l, id]),
      refresh,
      block: async (id, on) => {
        await chatBlock(id, on, cred);
        await refresh();
      },
      report: async (post, reason) => {
        await chatReport(post, reason, cred);
        setShown((l) => l.filter((x) => x !== post));
        await refresh();
      },
      remove: async (post) => {
        await chatDelete(post, cred);
      },
    };
  }, [state, cred, shown, refresh]);
  return <ChatCtx.Provider value={value}>{children}</ChatCtx.Provider>;
}

// What the database leaves in place of a post that had to stay for its thread.
export const isGone = (body: string) => body === 'Post removed' || body === 'Post deleted';

// Why a post is hidden from you, or null.
export function hiddenAs(chat: Pick<Chat, 'blocked' | 'reported' | 'shown'>, p: { id: number; author: string; parent_id: number | null }) {
  if (chat.shown.includes(p.id)) return null;
  const what = p.parent_id === null ? 'post' : 'reply';
  if (chat.blocked.includes(p.author)) return `Blocked ${what}`;
  if (chat.reported.includes(p.id)) return `You reported this ${what}`;
  return null;
}
