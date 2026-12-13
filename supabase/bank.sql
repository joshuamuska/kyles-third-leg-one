-- The league bank for the iPhone app: who owes dues, who has paid, what's been won and paid out.
-- It only keeps the books; no money moves through the app. Run once in Supabase's SQL editor,
-- after forum.sql and push.sql (it uses their passcode check). Safe to run again.
--
-- Every entry is one of:
--   charge    a manager owes the pot      (dues, a pick'em buy-in)
--   payment   a manager paid the pot
--   payout    the pot owes a manager      (champion, 2nd, a pick'em week)
--   paid_out  the pot paid a manager
-- Anyone with the league passcode can add or remove entries; each one records who did it, and
-- removed entries stay in the history. Amounts are private to the league: reading takes the
-- passcode too.

create table if not exists public.bank_entries (
  id bigint generated always as identity primary key,
  season int not null,
  manager text not null,
  kind text not null check (kind in ('charge', 'payment', 'payout', 'paid_out')),
  amount numeric(10, 2) not null check (amount > 0 and amount < 100000),
  note text not null default '' check (char_length(note) <= 120),
  created_by text not null,
  created_at timestamptz not null default now(),
  removed_by text,
  removed_at timestamptz
);
alter table public.bank_entries enable row level security;  -- no policies: functions only
revoke all on public.bank_entries from anon, authenticated;

create or replace function private.bank_manager_ok(p_manager text)
returns boolean
language sql
immutable
set search_path = ''
as $$ select p_manager in ('josh','brett','kyle','brandon','keith','brad','reis','noah','tyler','cody'); $$;
revoke all on function private.bank_manager_ok(text) from public, anon, authenticated;

create or replace function public.bank_add(
  p_season int, p_manager text, p_kind text, p_amount numeric, p_note text, p_by text, p_passcode text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare v_id bigint;
begin
  if not private.passcode_ok(p_passcode) then
    raise exception 'Wrong passcode.';
  end if;
  if not private.bank_manager_ok(p_by) or not private.bank_manager_ok(p_manager) then
    raise exception 'Pick a manager from the list.';
  end if;
  insert into public.bank_entries (season, manager, kind, amount, note, created_by)
  values (p_season, p_manager, p_kind, round(p_amount, 2), coalesce(trim(p_note), ''), p_by)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.bank_add(int, text, text, numeric, text, text, text) from public;
grant execute on function public.bank_add(int, text, text, numeric, text, text, text) to anon, authenticated;

create or replace function public.bank_remove(p_id bigint, p_by text, p_passcode text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.passcode_ok(p_passcode) then
    raise exception 'Wrong passcode.';
  end if;
  if not private.bank_manager_ok(p_by) then
    raise exception 'Pick a manager from the list.';
  end if;
  update public.bank_entries set removed_by = p_by, removed_at = now()
   where id = p_id and removed_at is null;
end;
$$;
revoke all on function public.bank_remove(bigint, text, text) from public;
grant execute on function public.bank_remove(bigint, text, text) to anon, authenticated;

create or replace function public.bank_list(p_season int, p_passcode text)
returns setof public.bank_entries
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.passcode_ok(p_passcode) then
    raise exception 'Wrong passcode.';
  end if;
  return query select * from public.bank_entries where season = p_season order by created_at desc, id desc;
end;
$$;
revoke all on function public.bank_list(int, text) from public;
grant execute on function public.bank_list(int, text) to anon, authenticated;
