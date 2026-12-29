-- Members-only Chat, step 2: LAUNCH DAY ONLY, after the new app and website are live for everyone.
-- From here on Chat can only be read through forum_read() (chat-private.sql), with a passcode + PIN.
-- Run it earlier and Chat stops loading in the league's current app and on the current website.
-- No posts are deleted. If forum.sql is ever run again, it reopens Chat, so run this after it.

do $$
begin
  if to_regprocedure('public.forum_read(text,bigint)') is null then
    raise exception 'Run chat-private.sql first.';
  end if;
  if to_regclass('private.chat_moderators') is null then
    raise exception 'Run chat-tools.sql first.';
  end if;
end;
$$;

drop policy if exists "Anyone can read posts" on public.forum_posts;
revoke all on public.forum_posts from anon, authenticated;

-- Brett gets reports too, now that his app has the Reports page.
insert into private.chat_moderators values ('brett') on conflict do nothing;
