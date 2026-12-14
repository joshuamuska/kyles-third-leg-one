-- Personal PINs: each manager signs in with the league passcode plus his own 6-digit PIN, and the
-- PIN is what says who he is, so nobody can post, pick or record money as someone else.
-- Run once in Supabase's SQL editor, after forum.sql, push.sql, pickem.sql and bank.sql (it
-- replaces their passcode checks). If you ever run one of those files again, run this one after it.
--
-- The last line creates a PIN for every manager who doesn't have one yet and shows the list ONCE.
-- Only a scrambled copy is stored, so save the list (Notes app, password manager) and text each
-- guy his own. To give someone a new PIN later, run these two lines (change the name):
--     delete from private.manager_pins where manager = 'brett';
--     select * from private.make_pins();
--
-- How the app and website send it: the passcode and the PIN together as one credential,
-- "<passcode>#<PIN>", in the same p_passcode field every function already takes.

create table if not exists private.manager_pins (
  manager text primary key,
  pin_hash text not null,
  updated_at timestamptz not null default now()
);
alter table private.manager_pins enable row level security;
revoke all on private.manager_pins from public, anon, authenticated;

-- Who a credential belongs to, or null.
create or replace function private.member_of(p_cred text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pin text := substring(coalesce(p_cred, '') from '#(\d{6})$');
  v_pass text := regexp_replace(coalesce(p_cred, ''), '#\d{6}$', '');
begin
  if v_pin is null or not private.passcode_ok(v_pass) then
    return null;
  end if;
  return (select manager from private.manager_pins where extensions.crypt(v_pin, pin_hash) = pin_hash limit 1);
end;
$$;
revoke all on function private.member_of(text) from public, anon, authenticated;

create or replace function private.member_ok(p_manager text, p_cred text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select p_manager is not null and private.member_of(p_cred) = p_manager; $$;
revoke all on function private.member_ok(text, text) from public, anon, authenticated;

-- A new 6-digit PIN for every manager without one, none matching another manager's. Shown once.
create or replace function private.make_pins()
returns table (manager text, pin text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  m text;
  p text;
begin
  foreach m in array array['josh','brett','kyle','brandon','keith','brad','reis','noah','tyler','cody'] loop
    if exists (select 1 from private.manager_pins mp where mp.manager = m) then
      continue;
    end if;
    loop
      p := lpad((floor(random() * 1000000))::int::text, 6, '0');
      exit when not exists (select 1 from private.manager_pins mp where extensions.crypt(p, mp.pin_hash) = mp.pin_hash);
    end loop;
    insert into private.manager_pins (manager, pin_hash) values (m, extensions.crypt(p, extensions.gen_salt('bf', 8)));
    manager := m;
    pin := p;
    return next;
  end loop;
end;
$$;
revoke all on function private.make_pins() from public, anon, authenticated;

-- Sign in: passcode + PIN in, manager id out.
create or replace function public.member_sign_in(p_cred text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v text := private.member_of(p_cred);
begin
  if v is null then
    raise exception 'Wrong passcode or PIN.';
  end if;
  return v;
end;
$$;
revoke all on function public.member_sign_in(text) from public;
grant execute on function public.member_sign_in(text) to anon, authenticated;

-- Change your own PIN to one you'll remember (6 digits, not another manager's).
create or replace function public.member_change_pin(p_cred text, p_new_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v text := private.member_of(p_cred);
begin
  if v is null then
    raise exception 'Wrong passcode or PIN.';
  end if;
  if p_new_pin is null or p_new_pin !~ '^\d{6}$' then
    raise exception 'A PIN is 6 digits.';
  end if;
  if exists (select 1 from private.manager_pins mp where mp.manager <> v and extensions.crypt(p_new_pin, mp.pin_hash) = mp.pin_hash) then
    raise exception 'Pick a different PIN.';
  end if;
  update private.manager_pins set pin_hash = extensions.crypt(p_new_pin, extensions.gen_salt('bf', 8)), updated_at = now()
   where manager = v;
end;
$$;
revoke all on function public.member_change_pin(text, text) from public;
grant execute on function public.member_change_pin(text, text) to anon, authenticated;

-- The app's old "is the passcode right?" check now means "is this a member's passcode + PIN?".
create or replace function public.league_check_passcode(p_passcode text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.member_of(p_passcode) is not null; $$;

-- forum.sql: posting needs your own credential.
create or replace function public.forum_post(p_author text, p_body text, p_passcode text, p_parent_id bigint default null)
returns public.forum_posts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_body text := btrim(coalesce(p_body, ''), E' \t\r\n');
  v_parent public.forum_posts;
  v_row public.forum_posts;
begin
  if not private.member_ok(p_author, p_passcode) then
    raise exception 'Wrong passcode or PIN.';
  end if;
  if v_body = '' then
    raise exception 'Posts can''t be empty.';
  end if;
  if char_length(v_body) > 1000 then
    raise exception 'Posts are limited to 1000 characters.';
  end if;
  if p_parent_id is not null then
    select * into v_parent from public.forum_posts where id = p_parent_id;
    if not found then
      raise exception 'That thread was deleted.';
    end if;
    if v_parent.parent_id is not null then
      raise exception 'Replies go on the thread, not on another reply.';
    end if;
    update public.forum_posts set last_activity = now() where id = p_parent_id;
  end if;
  insert into public.forum_posts (parent_id, author, body)
  values (p_parent_id, p_author, v_body)
  returning * into v_row;
  return v_row;
end;
$$;

-- push.sql: a phone signs up for notifications as its owner only.
create or replace function public.push_register(
  p_token text, p_manager text, p_passcode text, p_recaps boolean default true, p_forum boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[^\]]+\]$' then
    raise exception 'That isn''t an Expo push token.';
  end if;
  if not private.member_ok(p_manager, p_passcode) then
    raise exception 'Wrong passcode or PIN.';
  end if;
  insert into public.push_devices (token, manager, recaps, forum, updated_at)
  values (p_token, p_manager, coalesce(p_recaps, true), coalesce(p_forum, true), now())
  on conflict (token) do update
    set manager = excluded.manager, recaps = excluded.recaps, forum = excluded.forum, updated_at = now();
end;
$$;

-- pickem.sql: your own picks only.
create or replace function public.pickem_set(
  p_season int, p_week int, p_key text, p_pick int, p_manager text, p_passcode text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_lock timestamptz;
begin
  if not private.member_ok(p_manager, p_passcode) then
    raise exception 'Wrong passcode or PIN.';
  end if;
  if p_key is null or p_key !~ ('^' || p_season || '-' || p_week || '-[0-9]+-[0-9]+$') then
    raise exception 'That game isn''t in this week.';
  end if;
  if p_pick::text <> split_part(p_key, '-', 3) and p_pick::text <> split_part(p_key, '-', 4) then
    raise exception 'Pick one of the two teams in that game.';
  end if;
  select lock_at into v_lock from public.pickem_locks where season = p_season and week = p_week;
  if v_lock is null then
    raise exception 'Picks for week % aren''t open yet.', p_week;
  end if;
  if now() >= v_lock then
    raise exception 'Picks for week % are locked: the first game has kicked off.', p_week;
  end if;
  insert into public.pickem_picks (season, week, matchup_key, manager, pick, updated_at)
  values (p_season, p_week, p_key, p_manager, p_pick, now())
  on conflict (season, week, matchup_key, manager) do update set pick = excluded.pick, updated_at = now();
end;
$$;

create or replace function public.pickem_mine(p_season int, p_manager text, p_passcode text)
returns table (week int, matchup_key text, pick int)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.member_ok(p_manager, p_passcode) then
    raise exception 'Wrong passcode or PIN.';
  end if;
  return query select p.week, p.matchup_key, p.pick from public.pickem_picks p
                where p.season = p_season and p.manager = p_manager;
end;
$$;

-- bank.sql: entries are recorded by whoever is signed in, and only members can read the books.
create or replace function public.bank_add(
  p_season int, p_manager text, p_kind text, p_amount numeric, p_note text, p_by text, p_passcode text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare v_id bigint;
begin
  if not private.member_ok(p_by, p_passcode) then
    raise exception 'Wrong passcode or PIN.';
  end if;
  if not private.bank_manager_ok(p_manager) then
    raise exception 'Pick a manager from the list.';
  end if;
  insert into public.bank_entries (season, manager, kind, amount, note, created_by)
  values (p_season, p_manager, p_kind, round(p_amount, 2), coalesce(trim(p_note), ''), p_by)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.bank_remove(p_id bigint, p_by text, p_passcode text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.member_ok(p_by, p_passcode) then
    raise exception 'Wrong passcode or PIN.';
  end if;
  update public.bank_entries set removed_by = p_by, removed_at = now()
   where id = p_id and removed_at is null;
end;
$$;

create or replace function public.bank_list(p_season int, p_passcode text)
returns setof public.bank_entries
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.member_of(p_passcode) is null then
    raise exception 'Wrong passcode or PIN.';
  end if;
  return query select * from public.bank_entries where season = p_season order by created_at desc, id desc;
end;
$$;

-- Everyone's PIN, shown this one time. Save them before closing this tab.
select * from private.make_pins() order by manager;
