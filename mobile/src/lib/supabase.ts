import { SUPABASE } from '@/lib/config';
import type { ForumPost } from '@/lib/types';

// Plain REST calls, the same way the website talks to Supabase. Most reads are public, but Chat
// and the bank take your passcode and PIN. Every write goes through a database function that checks the league passcode (see supabase/forum.sql and push.sql).
async function sb<T>(path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { apikey: SUPABASE.key };
  if (SUPABASE.key.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE.key}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let r: Response;
  try {
    r = await fetch(`${SUPABASE.url}/rest/v1/${path}`, {
      method: body !== undefined ? 'POST' : 'GET',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Couldn't reach the forum. Try again in a minute.");
  }
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && j.message) || `Forum error (${r.status}).`);
  return j as T;
}

export type Thread = ForumPost & { replies: ForumPost[] };

// A function whose SQL file hasn't been run in Supabase yet.
export const isMissing = (e: unknown) => e instanceof Error && /could not find the function/i.test(e.message);

// Chat is for members: reading takes your credential (supabase/chat-private.sql). Until Josh has run
// that file the function doesn't exist, so this reads the old public way. After launch that way is closed.
async function readPosts(cred: string, thread: number | null): Promise<ForumPost[]> {
  try {
    return await sb<ForumPost[]>('rpc/forum_read', { p_cred: cred, p_thread: thread });
  } catch (e) {
    if (!isMissing(e)) throw e;
  }
  if (thread !== null) return sb<ForumPost[]>(`forum_posts?select=*&or=(id.eq.${thread},parent_id.eq.${thread})&order=created_at.asc`);
  const top = await sb<ForumPost[]>('forum_posts?select=*&parent_id=is.null&order=last_activity.desc&limit=50');
  if (!top.length) return [];
  return [...top, ...(await sb<ForumPost[]>(`forum_posts?select=*&parent_id=in.(${top.map((t) => t.id).join(',')})&order=created_at.asc`))];
}

// Posts come oldest first. Threads go by latest activity.
export const toThreads = (posts: ForumPost[]): Thread[] =>
  posts
    .filter((p) => p.parent_id === null)
    .sort((a, b) => Date.parse(b.last_activity) - Date.parse(a.last_activity))
    .map((t) => ({ ...t, replies: posts.filter((r) => r.parent_id === t.id) }));

export const loadThreads = async (cred: string) => toThreads(await readPosts(cred, null));
export const loadThread = async (id: number, cred: string) => toThreads(await readPosts(cred, id)).find((t) => t.id === id) ?? null;

export const post = (author: string, body: string, passcode: string, parentId: number | null = null) =>
  sb<ForumPost>('rpc/forum_post', { p_author: author, p_body: body, p_passcode: passcode, p_parent_id: parentId });

// Reports, blocks and deleting your own posts (supabase/chat-tools.sql).
export type ChatMine = { blocked: string[]; reported: number[]; moderators: string[]; waiting: number };
export type ChatReport = {
  id: number;
  post_id: number | null;
  author: string | null;
  body: string | null;
  posted_at: string | null;
  reporter: string;
  reason: string;
  created_at: string;
  outcome: 'kept' | 'removed' | 'done' | null;
};
export const REASONS = ['Harassment or threats', 'Hate speech', 'Sexual content', 'Spam', 'Something else'];
export const chatMine = (cred: string) => sb<ChatMine>('rpc/chat_mine', { p_cred: cred });
export const chatBlock = (manager: string, on: boolean, cred: string) => sb<null>('rpc/chat_block', { p_manager: manager, p_on: on, p_cred: cred });
export const chatReport = (id: number, reason: string, cred: string) => sb<null>('rpc/chat_report', { p_post: id, p_reason: reason, p_cred: cred });
export const chatDelete = (id: number, cred: string) => sb<null>('rpc/chat_delete', { p_post: id, p_cred: cred });
export const chatDeleteRequest = (cred: string) => sb<null>('rpc/chat_delete_request', { p_cred: cred });
export const chatReports = (cred: string) => sb<ChatReport[]>('rpc/chat_reports', { p_cred: cred });
export const chatHandle = (id: number, remove: boolean, cred: string) => sb<null>('rpc/chat_handle', { p_id: id, p_remove: remove, p_cred: cred });
export const chatWords = (cred: string) => sb<string[]>('rpc/chat_words', { p_cred: cred });
export const chatWordSet = (word: string, on: boolean, cred: string) => sb<null>('rpc/chat_word_set', { p_word: word, p_on: on, p_cred: cred });

// Signing in (supabase/pins.sql): the league passcode and your 6-digit PIN travel together as one
// credential, "passcode#PIN", in the p_passcode field every function takes. The PIN says who you are.
export const credential = (passcode: string, pin: string) => `${passcode}#${pin}`;
export const isCredential = (s: string) => /#\d{6}$/.test(s);
export const memberSignIn = (cred: string) => sb<string>('rpc/member_sign_in', { p_cred: cred });
export const changePin = (cred: string, newPin: string) => sb<null>('rpc/member_change_pin', { p_cred: cred, p_new_pin: newPin });

// Manager colors (supabase/colors.sql): manager -> color key.
export const loadColors = async () =>
  Object.fromEntries((await sb<{ manager: string; color: string }[]>('manager_colors?select=manager,color')).map((r) => [r.manager, r.color]));
export const setColor = (color: string, cred: string) => sb<null>('rpc/color_set', { p_color: color, p_cred: cred });

export type PushPrefs = { recaps: boolean; forum: boolean };

export const registerPush = (token: string, manager: string, passcode: string, prefs: PushPrefs) =>
  sb<null>('rpc/push_register', {
    p_token: token,
    p_manager: manager,
    p_passcode: passcode,
    p_recaps: prefs.recaps,
    p_forum: prefs.forum,
  });

export const unregisterPush = (token: string) => sb<null>('rpc/push_unregister', { p_token: token });

// Pick'em (supabase/pickem.sql). Everyone's picks show once a week locks; your own any time.
export type Pick = { week: number; matchup_key: string; manager: string; pick: number | null };

export const pickemLocks = (season: number) =>
  sb<{ week: number; lock_at: string }[]>(`pickem_locks?select=week,lock_at&season=eq.${season}`);

export const pickemPublic = (season: number) => sb<Pick[]>('rpc/pickem_public', { p_season: season });

export const pickemMine = (season: number, manager: string, passcode: string) =>
  sb<Omit<Pick, 'manager'>[]>('rpc/pickem_mine', { p_season: season, p_manager: manager, p_passcode: passcode });

export const pickemSet = (season: number, week: number, key: string, pick: number, manager: string, passcode: string) =>
  sb<null>('rpc/pickem_set', { p_season: season, p_week: week, p_key: key, p_pick: pick, p_manager: manager, p_passcode: passcode });

// Near-live scores (supabase/live.sql), written once a minute during games by scripts/live.py.
export type LiveSide = { espnId: number; score: number; projLive: number | null; pts: Record<string, number> };
export type LiveRow = { season: number; week: number; updated: string; games: { key: string; home: LiveSide; away: LiveSide }[] };

export async function loadLive(): Promise<LiveRow | null> {
  const rows = await sb<{ data: LiveRow }[]>('live_scores?select=data&id=eq.1');
  return rows[0]?.data ?? null;
}

// League bank (supabase/bank.sql): bookkeeping only; reading and writing take the passcode.
export type BankKind = 'charge' | 'payment' | 'payout' | 'paid_out';
export type BankEntry = {
  id: number;
  season: number;
  manager: string;
  kind: BankKind;
  amount: number;
  note: string;
  created_by: string;
  created_at: string;
  removed_by: string | null;
  removed_at: string | null;
};

export const bankList = async (season: number, passcode: string) =>
  (await sb<BankEntry[]>('rpc/bank_list', { p_season: season, p_passcode: passcode })).map((e) => ({ ...e, amount: Number(e.amount) }));

export const bankAdd = (season: number, manager: string, kind: BankKind, amount: number, note: string, by: string, passcode: string) =>
  sb<number>('rpc/bank_add', {
    p_season: season,
    p_manager: manager,
    p_kind: kind,
    p_amount: amount,
    p_note: note,
    p_by: by,
    p_passcode: passcode,
  });

export const bankRemove = (id: number, by: string, passcode: string) => sb<null>('rpc/bank_remove', { p_id: id, p_by: by, p_passcode: passcode });
