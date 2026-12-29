-- Chat reports, blocking, deleting your own posts and the word filter. Run once in Supabase's SQL editor, after
-- chat-private.sql. Safe to run again: reports, blocks and your own word changes are kept.
-- If you ever run push.sql again, run this one after it (both set up the new-post notification).
--
-- Who gets reports: everyone in private.chat_moderators. Josh to start; chat-private-launch.sql adds
-- Brett, because the Reports page isn't in the league's app until then. To add someone else:
--     insert into private.chat_moderators values ('keith');
-- Blocked words: the same people add and delete them in the app, Settings > Blocked words. The list
-- starts empty and stays in this database, never in the public repo.

create table if not exists private.chat_moderators (manager text primary key);
-- The first version of this file came with a starter list, stored scrambled. Josh chose to start empty (Dec 29).
drop table if exists private.chat_words;
drop function if exists private.chat_word_add(text), private.chat_word_remove(text), private.chat_hash(text);
create table if not exists private.chat_blocked_words (
  word text primary key check (word ~ '^[a-z]{2,40}$'),
  added_by text not null,
  added_at timestamptz not null default now()
);
create table if not exists private.chat_blocks (
  manager text not null,
  blocked text not null,
  created_at timestamptz not null default now(),
  primary key (manager, blocked)
);
-- One row per report. The post's words are copied here, so removing a post never loses them.
-- "Delete my info" requests land here too, with no post.
create table if not exists private.chat_reports (
  id bigint generated always as identity primary key,
  post_id bigint references public.forum_posts (id) on delete set null,
  author text,
  body text,
  posted_at timestamptz,
  reporter text not null,
  reason text not null,
  created_at timestamptz not null default now(),
  outcome text check (outcome in ('kept', 'removed', 'done')),
  handled_by text,
  handled_at timestamptz,
  unique (post_id, reporter)
);
alter table private.chat_moderators enable row level security;
alter table private.chat_blocked_words enable row level security;
alter table private.chat_blocks enable row level security;
alter table private.chat_reports enable row level security;
revoke all on private.chat_moderators, private.chat_blocked_words, private.chat_blocks, private.chat_reports from public, anon, authenticated;

insert into private.chat_moderators values ('josh') on conflict do nothing;

-- ---- Word filter: matched as whole words ----

-- Checked as typed, and again with look-alike characters (0 for o, @ for a)
-- turned into letters, and with stretched-out letters shortened.
create or replace function private.chat_filter() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1
      from unnest(array[lower(new.body), translate(lower(new.body), '013457@$!', 'oieastasi'),
                        regexp_replace(lower(new.body), '(.)\1{2,}', '\1', 'g'),
                        regexp_replace(lower(new.body), '(.)\1{2,}', '\1\1', 'g')]) as v(txt),
           regexp_split_to_table(v.txt, '[^a-z]+') as w
      join private.chat_blocked_words b on b.word = w) then
    raise exception 'That word isn''t allowed in Chat.';
  end if;
  return new;
end;
$$;
drop trigger if exists chat_filter on public.forum_posts;
create trigger chat_filter before insert on public.forum_posts for each row execute function private.chat_filter();

-- ---- What the app calls. Each one takes your passcode + PIN. ----

create or replace function private.chat_me(p_cred text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v text := private.member_of(p_cred);
begin
  if v is null then
    raise exception 'Wrong passcode or PIN.';
  end if;
  return v;
end;
$$;

-- Who you've blocked, what you've reported, who handles reports, and (for them) how many are waiting.
create or replace function public.chat_mine(p_cred text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v text := private.chat_me(p_cred);
begin
  return jsonb_build_object(
    'blocked', coalesce((select jsonb_agg(blocked order by created_at) from private.chat_blocks where manager = v), '[]'),
    'reported', coalesce((select jsonb_agg(post_id) from private.chat_reports where reporter = v and post_id is not null and outcome is distinct from 'removed'), '[]'),
    'moderators', coalesce((select jsonb_agg(manager order by manager) from private.chat_moderators), '[]'),
    'waiting', case when exists (select 1 from private.chat_moderators where manager = v)
                    then (select count(*) from private.chat_reports where outcome is null) else 0 end);
end;
$$;

create or replace function public.chat_block(p_manager text, p_on boolean, p_cred text) returns void
language plpgsql security definer set search_path = ''
as $$
declare v text := private.chat_me(p_cred);
begin
  if not p_on then
    delete from private.chat_blocks where manager = v and blocked = p_manager;
  elsif p_manager = v or not exists (select 1 from private.manager_pins where manager = p_manager) then
    raise exception 'You can''t block that person.';
  else
    insert into private.chat_blocks (manager, blocked) values (v, p_manager) on conflict do nothing;
  end if;
end;
$$;

-- Tells the people who handle reports. A notification problem never stops a report from saving.
create or replace function private.chat_tell(p_title text, p_body text) returns void
language plpgsql security definer set search_path = ''
as $$
declare v_messages jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', d.token, 'title', p_title, 'body', p_body, 'sound', 'default',
           'data', jsonb_build_object('url', '/reports')))
    into v_messages
    from public.push_devices d join private.chat_moderators m on m.manager = d.manager;
  if v_messages is not null then
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := v_messages,
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb);
  end if;
exception when others then
  raise warning 'chat_tell: %', sqlerrm;
end;
$$;

create or replace function public.chat_report(p_post bigint, p_reason text, p_cred text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v text := private.chat_me(p_cred);
  v_post public.forum_posts;
  v_new bigint;
begin
  if p_reason is null or p_reason not in ('Harassment or threats', 'Hate speech', 'Sexual content', 'Spam', 'Something else') then
    raise exception 'Pick a reason.';
  end if;
  select * into v_post from public.forum_posts where id = p_post;
  if not found then
    raise exception 'That post was deleted.';
  end if;
  if v_post.author = v then
    raise exception 'That''s your own post.';
  end if;
  insert into private.chat_reports (post_id, author, body, posted_at, reporter, reason)
  values (v_post.id, v_post.author, v_post.body, v_post.created_at, v, p_reason)
  on conflict (post_id, reporter) do nothing
  returning id into v_new;
  if v_new is not null then
    perform private.chat_tell(initcap(v) || ' reported a post', p_reason);
  end if;
end;
$$;

-- Delete your own post, for good. A thread other people have replied to stays as "Post deleted", so
-- their replies aren't lost. If it was reported, the report keeps its copy.
create or replace function public.chat_delete(p_post bigint, p_cred text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v text := private.chat_me(p_cred);
  v_author text;
begin
  select author into v_author from public.forum_posts where id = p_post for update;
  if not found then
    return;
  end if;
  if v_author <> v then
    raise exception 'You can only delete your own posts.';
  end if;
  if exists (select 1 from public.forum_posts where parent_id = p_post) then
    update public.forum_posts set body = 'Post deleted' where id = p_post;
  else
    delete from public.forum_posts where id = p_post;
  end if;
end;
$$;

create or replace function public.chat_delete_request(p_cred text) returns void
language plpgsql security definer set search_path = ''
as $$
declare v text := private.chat_me(p_cred);
begin
  if exists (select 1 from private.chat_reports where reporter = v and reason = 'Delete my info' and outcome is null) then
    return;
  end if;
  insert into private.chat_reports (reporter, reason) values (v, 'Delete my info');
  perform private.chat_tell(initcap(v) || ' asked to have his info deleted', 'Open Reports');
end;
$$;

create or replace function private.chat_mod(p_cred text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v text := private.chat_me(p_cred);
begin
  if not exists (select 1 from private.chat_moderators where manager = v) then
    raise exception 'You can''t see reports.';
  end if;
  return v;
end;
$$;

-- Everything waiting, oldest first, then the 50 handled most recently.
create or replace function public.chat_reports(p_cred text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.chat_mod(p_cred);
  return coalesce((select jsonb_agg(to_jsonb(r)) from (
    (select * from private.chat_reports where outcome is null order by created_at)
    union all
    (select * from private.chat_reports where outcome is not null order by handled_at desc limit 50)) r), '[]');
end;
$$;

-- The blocked words, for the people who handle reports: the list, and adding or deleting one.
create or replace function public.chat_words(p_cred text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.chat_mod(p_cred);
  return coalesce((select jsonb_agg(word order by word) from private.chat_blocked_words), '[]');
end;
$$;

create or replace function public.chat_word_set(p_word text, p_on boolean, p_cred text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v text := private.chat_mod(p_cred);
  w text := lower(btrim(coalesce(p_word, '')));
begin
  if not p_on then
    delete from private.chat_blocked_words where word = w;
  elsif w !~ '^[a-z]{2,40}$' then
    raise exception 'One word at a time, letters only.';
  else
    insert into private.chat_blocked_words (word, added_by) values (w, v) on conflict do nothing;
  end if;
end;
$$;

-- Keep or remove a reported post, or mark a "Delete my info" request done. Every open report on the
-- same post is settled together. A removed post stays in its thread as "Post removed", so the
-- replies survive, and its words stay in chat_reports.
create or replace function public.chat_handle(p_id bigint, p_remove boolean, p_cred text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v text := private.chat_mod(p_cred);
  r private.chat_reports;
begin
  select * into r from private.chat_reports where id = p_id;
  if not found or r.outcome is not null then
    return;
  end if;
  if r.reason = 'Delete my info' then
    update private.chat_reports set outcome = 'done', handled_by = v, handled_at = now() where id = p_id;
    return;
  end if;
  if p_remove then
    update public.forum_posts set body = 'Post removed' where id = r.post_id;
  end if;
  update private.chat_reports set outcome = case when p_remove then 'removed' else 'kept' end, handled_by = v, handled_at = now()
   where outcome is null and (id = p_id or post_id = r.post_id);
end;
$$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.chat_mine(text), public.chat_block(text, boolean, text), public.chat_report(bigint, text, text), public.chat_delete(bigint, text),
  public.chat_delete_request(text), public.chat_reports(text), public.chat_handle(bigint, boolean, text),
  public.chat_words(text), public.chat_word_set(text, boolean, text) from public;
grant execute on function public.chat_mine(text), public.chat_block(text, boolean, text), public.chat_report(bigint, text, text), public.chat_delete(bigint, text),
  public.chat_delete_request(text), public.chat_reports(text), public.chat_handle(bigint, boolean, text),
  public.chat_words(text), public.chat_word_set(text, boolean, text) to anon, authenticated;

-- Same new-post notification as push.sql, except people who blocked the author don't get it.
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
   where d.forum and d.manager <> new.author
     and not exists (select 1 from private.chat_blocks b where b.manager = d.manager and b.blocked = new.author);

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

notify pgrst, 'reload schema';
