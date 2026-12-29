-- Chat reports, blocking, deleting your own posts and the word filter. Run once in Supabase's SQL editor, after
-- chat-private.sql. Safe to run again: reports, blocks and your own word changes are kept.
-- If you ever run push.sql again, run this one after it (both set up the new-post notification).
--
-- Who gets reports: everyone in private.chat_moderators. Josh to start; chat-private-launch.sql adds
-- Brett, because the Reports page isn't in the league's app until then. To add someone else:
--     insert into private.chat_moderators values ('keith');
-- The word filter: only fingerprints of the words are kept, so the list isn't readable here.
--     select private.chat_word_add('word');      select private.chat_word_remove('word');

create table if not exists private.chat_moderators (manager text primary key);
create table if not exists private.chat_words (hash text primary key, off boolean not null default false);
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
alter table private.chat_words enable row level security;
alter table private.chat_blocks enable row level security;
alter table private.chat_reports enable row level security;
revoke all on private.chat_moderators, private.chat_words, private.chat_blocks, private.chat_reports from public, anon, authenticated;

insert into private.chat_moderators values ('josh') on conflict do nothing;

-- ---- Word filter: slurs only, matched as whole words ----

create or replace function private.chat_hash(p_word text) returns text
language sql immutable set search_path = ''
as $$ select encode(sha256(convert_to(regexp_replace(lower(p_word), '(.)\1{2,}', '\1\1', 'g'), 'UTF8')), 'hex'); $$;

create or replace function private.chat_word_add(p_word text) returns void
language sql set search_path = ''
as $$ insert into private.chat_words (hash) values (private.chat_hash(btrim(p_word))) on conflict (hash) do update set off = false; $$;

create or replace function private.chat_word_remove(p_word text) returns void
language sql set search_path = ''
as $$ insert into private.chat_words (hash, off) values (private.chat_hash(btrim(p_word)), true) on conflict (hash) do update set off = true; $$;

insert into private.chat_words (hash) values
  ('038c9ccdd226f5728bd0a945bdbb0a25c0f877f2f36f4092ee8c004e810aa300'),
  ('044eb98b18769b887d5a0258f675e413058b8e9fc9b9786b418bfc6f03f26c98'),
  ('08a841e996781e9e77d30a4e4420a8f501a280b00624e6d1224bf54aaff73eba'),
  ('0ce875d620076b533c6e681abaa0dc5d9a941366bb000a02ec5351f341b96c61'),
  ('120f6e5b4ea32f65bda68452fcfaaef06b0136e1d0e4a6f60bc3771fa0936dd6'),
  ('1290d04b901d01be931cf9d6dc72938028c730f3f74e12629d7735f4fdfed660'),
  ('12e6274e4309293e2d480272b49a6c7c73a6a6b22678ba226b533c67006c17d1'),
  ('158869a97379229b7681efae9d7f9c9214134e836d649ba53477c0c111414d59'),
  ('16ea09fc78ca83ca502cbcf2377acdf280bf18f61e259153f0868405eedab5ef'),
  ('17a110e5332848721f27510e1e2bca710a321663bb8a5632e0e46a820fc9e28a'),
  ('17bde8b4064612e266eaa1b5b1dfa054d1e6dd263f66b392159006d2c9a8ae8a'),
  ('185e40a6e501023761eabba32424b60ee24131331ee4e6d863f36767a9b12e4c'),
  ('1923333d8c90ca538e80afbc768de6c5427139b802fd1ac5e442954e2922a364'),
  ('1bd8f1f4dcd46637afe4d31590ba0c9b07edb734ea401e26866fff72546b0e2b'),
  ('1e02eec4f1095143be282056557034d4e8ab915342c1af508223141d472d2347'),
  ('22fc75e65a0e9d34324092a7c6a8dba961853294abca4e5914e60c550f48e0c2'),
  ('268651b3ece980102f18871fde07189372961e056f858ca147a28d004f876b03'),
  ('3316aa6220abf0a9bf0b15c39da7b7279df4a5ecc7802b5c007360d6de913028'),
  ('333f7618092958c75b8c5af6f1ec77b42803922a0fc6ff1570a8af3a3aab3b4a'),
  ('33740da8a87dc7defbdbb7d06549dd8d82a33000a25293ceb9af687eb16bef22'),
  ('341d56384afc0f47b34ca18273e793be555507a49444c30d3d0588688de46cb3'),
  ('37ca1b80c13ba3a8ee2fe2b3f9fa9eebcb2a40b3709a070f3250fa0ed22e75fa'),
  ('3b1e0d7c5dd45583867e897943e37a940a7e7321022317dd3deea01963ee365e'),
  ('3b8b608d728d182779effdc7f6b46db79ef25382bff0fcbcf99b09af0034b778'),
  ('3e9b6f64e16741a27c4a64bdfa374c46357265eace6c461ed8d72ef0b0d7b586'),
  ('3eed6d8f9ba46205b8fba3d622d26832fcc2a342b65e940a538aeb8c4d32af2d'),
  ('402f7ebd98864afed4817ff4718d357dbfa95458aa4236d6c5959536956fa4e5'),
  ('448b303c89bef07153d6625b53685248d5e81290259d0181808c3826d9e3e323'),
  ('45cd3e1bb472d8e285a160a95f6409ec5ce86102e9caaaf0b63fc11db04ab559'),
  ('4bfae123d170d6d6e75fa02618b520361711b7941d7cec20d7772fa35908aa95'),
  ('4e4b521a9e0bc89729b5aa1f57d8b4b20b463e820ebc8d38fa958c8acd950037'),
  ('5b3ae48be122f7ed19b4cc587649f41f9d2565df51cfa332f8e7806f4ebb9032'),
  ('6d1833779e389477ac6757e19c371df8e141bd67bc83e4b596dfc8a1947db29d'),
  ('7122c9a14ba2d20ebb6ebc763eb8433eee8877a22d84ff75e6056a81bf7cd0ee'),
  ('82159dd02870c13ec30e4f146db7c317aca568469d0e7e22b8610a2eaa3d3924'),
  ('87d1690e74a1d8276d11401dc3da66b774e8f1cade9758b9ddf8737166ca73b7'),
  ('88c03c20620401e26e4872f2a530b5e04dd930cc192896417ad8b2209cda1bef'),
  ('8f5083e3e5c7dc8932f2bf58212f963f3a44752618c96297f82623f736c52738'),
  ('98b52c4b6b7d1f48e7477a5ccc10955dd195d0ac5a38c8281bfeb08762634909'),
  ('9915ba2d822280f22c283df4e76584a40e0119fc58f73c5f84d4fdb04d04fa6f'),
  ('9d57436661e1dce7d4506378319b1d62c6677bae3794b9cb048cbb5a9844d478'),
  ('9ee4d2748732a9bb47ec740f1e3758bd433e8cb126e86f1e68c5a9de6a98f6ce'),
  ('a2bd9297e27356a7f48c1d39de97bd0bcffc7994f8e25c94e55c94711d0b9aaa'),
  ('a666298433d9eebb118b098e81705c54817fbeca1c46130750c413889f31b334'),
  ('b0105c79560bb5dd1e32b6035c46d94bf60b3296a1f7511806c58c201cbe597b'),
  ('b0d3010932f81469278c4f72df1bb9ebfdd8597dc54b8789bb67bab28654a993'),
  ('ba3ef04a5ab98282e3db75a7fc6e633e3a676b54af802242eb8166b28863603f'),
  ('ba59331131251da4ca819aa8bd51bb0636e3969bd224b1210d6420c84da5ad49'),
  ('bb209d506bb8b17815af0e50923c3d8f65985dab91083f026f1881a7430c5cc7'),
  ('bb2f9b16e6c79237206457f9d4e79bb9c58319011ef9b4a621fc2f3eda9a2c05'),
  ('bbcd2f1eb11865fd416ce2402bf1b7c567329215b240794944504341bc72cef0'),
  ('bd331fb1d24298f52943034a243a341877957b895f4372b11babb87262904ed6'),
  ('be4b776c17626de95a30a4f2d33ee2341b25e1d29ab9f8f0a1544d62428b2412'),
  ('c1cabb6f6e431f9c4dea4c3b3264d6fe3829241d674f3496a2dfff6658f0363e'),
  ('c206da7d46679512d3b46a59c7c3a63e13c003f0248d37377fdbb680b3b4c709'),
  ('c3de533e9b7fe63b79f648687a30d2861edd92fe7c3cd1f2c485e0a605367624'),
  ('c74677aba35aef499bbe96dcc049c77700ca13835bb4930706da85ecdba4e156'),
  ('cc02032349c833ac5e97bac094560ed40e09acf34cb1978ab7a9840b9bf15b4d'),
  ('d18940146880e405cc4fd3e83ee07332b584619a061c0d7c87c5b2394fbaf204'),
  ('d68d180eade0ca842545b479eef5b8dc277640b09470b0535e97e9eadaa2ae17'),
  ('da0a6b1b9213d48ff10cc45733cc8a925dbd2afb26320ed488ac2efa9a8ae33a'),
  ('daec0c235d3135fc1c60aee787f784c59c4d53b2041ff2bacd0d3bebda7246a8'),
  ('e7b98c6aa5b944e0b315d350d423f895ac9e44fb84f1534b18c2572370a67b9e'),
  ('eef3bd091670c3447022d619c06ad15de96da72b5a66f28bb8b75d1b1c12a05f'),
  ('f1eddc6c30cbff7bdfbfbabafc605b58ce7067b25c4f6e9b24bdb252f4ecdcb9'),
  ('f9d0d9b18ae9033a5ea36df19bf279b059e887a9ae785db81117bceaecc95933'),
  ('faa3c2b60da2f744f25f86eb9239025fadd696bf804ca5eb07c0bfdce9ac8be3')
on conflict do nothing;

-- Checked as typed, and again with look-alike characters (0 for o, @ for a)
-- turned into letters, and with stretched-out letters shortened.
create or replace function private.chat_filter() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1
      from unnest(array[lower(new.body), translate(lower(new.body), '013457@$!', 'oieastasi'),
                        regexp_replace(lower(new.body), '(.)\1{2,}', '\1', 'g')]) as v(txt),
           regexp_split_to_table(v.txt, '[^a-z]+') as w
      join private.chat_words b on b.hash = private.chat_hash(w) and not b.off) then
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
  public.chat_delete_request(text), public.chat_reports(text), public.chat_handle(bigint, boolean, text) from public;
grant execute on function public.chat_mine(text), public.chat_block(text, boolean, text), public.chat_report(bigint, text, text), public.chat_delete(bigint, text),
  public.chat_delete_request(text), public.chat_reports(text), public.chat_handle(bigint, boolean, text) to anon, authenticated;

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
