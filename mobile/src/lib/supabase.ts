import { SUPABASE } from '@/lib/config';
import type { ForumPost } from '@/lib/types';

// Plain REST calls, the same way the website talks to Supabase. Reads are public; every write goes
// through a database function that checks the league passcode (see supabase/forum.sql and push.sql).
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

export async function loadThreads(limit = 50): Promise<Thread[]> {
  const threads = await sb<ForumPost[]>(
    `forum_posts?select=id,parent_id,author,body,created_at&parent_id=is.null&order=last_activity.desc&limit=${limit}`,
  );
  if (!threads.length) return [];
  const replies = await sb<ForumPost[]>(
    `forum_posts?select=id,parent_id,author,body,created_at&parent_id=in.(${threads.map((t) => t.id).join(',')})&order=created_at.asc`,
  );
  return threads.map((t) => ({ ...t, replies: replies.filter((r) => r.parent_id === t.id) }));
}

export async function loadThread(id: number): Promise<Thread | null> {
  const [t] = await sb<ForumPost[]>(`forum_posts?select=id,parent_id,author,body,created_at&id=eq.${id}`);
  if (!t) return null;
  const replies = await sb<ForumPost[]>(
    `forum_posts?select=id,parent_id,author,body,created_at&parent_id=eq.${id}&order=created_at.asc`,
  );
  return { ...t, replies };
}

export const post = (author: string, body: string, passcode: string, parentId: number | null = null) =>
  sb<ForumPost>('rpc/forum_post', { p_author: author, p_body: body, p_passcode: passcode, p_parent_id: parentId });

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
