-- Push notifications for the Kyle's 3rd Leg iPhone app.
-- Run this whole file once in Supabase: SQL Editor > New query > paste > Run.
-- Run supabase/forum.sql first (this file uses its passcode). Safe to run again later.
-- There are no secrets in this file.
--
-- What it sets up:
--   push_devices          one row per phone: its Expo push token, whose phone it is, and what it wants
--   league_check_passcode lets the app check the passcode when someone signs in
--   push_register         the app saves its token here (needs the league passcode)
--   push_unregister       the app removes its token here (sign out, or notifications turned off)
--   forum_notify trigger  every new forum post or reply is pushed to everyone else who wants forum alerts
-- Recap and weekly-roundup alerts are sent by scripts/notify.py in the daily GitHub workflow,
-- which reads push_devices with the service role key.

create extension if not exists pg_net with schema extensions;

create table if not exists public.push_devices (
  token text primary key,
  manager text not null,
  recaps boolean not null default true,
  forum boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Row level security with no policies: the website's publishable key can't read or change this table
-- at all. Only the functions below (and the service role key in the GitHub workflow) can.
alter table public.push_devices enable row level security;
revoke all on public.push_devices from anon, authenticated;

create or replace function private.passcode_ok(p_passcode text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_hash text;
begin
  select passcode_hash into v_hash from private.forum_secret limit 1;
  return v_hash is not null and p_passcode is not null and extensions.crypt(p_passcode, v_hash) = v_hash;
end;
$$;
revoke all on function private.passcode_ok(text) from public, anon, authenticated;

create or replace function public.league_check_passcode(p_passcode text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.passcode_ok(p_passcode); $$;
revoke all on function public.league_check_passcode(text) from public;
grant execute on function public.league_check_passcode(text) to anon, authenticated;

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
  -- Same name list as forum_post() in forum.sql.
  if p_manager is null or p_manager not in ('josh','brett','kyle','brandon','keith','brad','reis','noah','tyler','cody') then
    raise exception 'Pick your name from the list.';
  end if;
  if not private.passcode_ok(p_passcode) then
    raise exception 'Wrong passcode.';
  end if;
  insert into public.push_devices (token, manager, recaps, forum, updated_at)
  values (p_token, p_manager, coalesce(p_recaps, true), coalesce(p_forum, true), now())
  on conflict (token) do update
    set manager = excluded.manager, recaps = excluded.recaps, forum = excluded.forum, updated_at = now();
end;
$$;
revoke all on function public.push_register(text, text, text, boolean, boolean) from public;
grant execute on function public.push_register(text, text, text, boolean, boolean) to anon, authenticated;

create or replace function public.push_unregister(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$ delete from public.push_devices where token = p_token; $$;
revoke all on function public.push_unregister(text) from public;
grant execute on function public.push_unregister(text) to anon, authenticated;

-- New forum post -> push to every other manager who has forum alerts on.
-- pg_net sends the request in the background, so posting never waits on Expo.
create or replace function private.forum_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := initcap(new.author);
  v_thread bigint := coalesce(new.parent_id, new.id);
  v_starter text;
  v_title text;
  v_messages jsonb;
begin
  if new.parent_id is null then
    v_title := v_name || ' started a thread';
  else
    select author into v_starter from public.forum_posts where id = new.parent_id;
    v_title := v_name || ' replied' ||
      case when v_starter = new.author then ' in their thread'
           when v_starter is not null then ' to ' || initcap(v_starter) || '''s thread'
           else '' end;
  end if;

  select jsonb_agg(jsonb_build_object(
           'to', d.token,
           'title', v_title,
           'body', left(regexp_replace(new.body, '\s+', ' ', 'g'), 180),
           'sound', 'default',
           'data', jsonb_build_object('url', '/thread/' || v_thread)))
    into v_messages
    from public.push_devices d
   where d.forum and d.manager <> new.author;

  if v_messages is not null then
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := v_messages,
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb);
  end if;
  return new;
exception when others then
  -- A notification problem must never stop a post from saving.
  raise warning 'forum_notify: %', sqlerrm;
  return new;
end;
$$;
revoke all on function private.forum_notify() from public, anon, authenticated;

drop trigger if exists forum_notify on public.forum_posts;
create trigger forum_notify after insert on public.forum_posts
  for each row execute function private.forum_notify();
