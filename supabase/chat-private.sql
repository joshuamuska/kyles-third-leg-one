-- Members-only Chat, step 1: lets signed-in managers read Chat with their passcode + PIN.
-- Run once in Supabase's SQL editor, after pins.sql (it uses the PIN check). Safe to run again.
--
-- This only adds a new way to read. The league's current app and website keep working as they are.
-- On launch day, run chat-private-launch.sql to stop everyone else from reading.

-- No thread: the 50 most recently active threads and their replies. With one: that thread and its replies.
create or replace function public.forum_read(p_cred text, p_thread bigint default null)
returns setof public.forum_posts
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.member_of(p_cred) is null then
    raise exception 'Wrong passcode or PIN.';
  end if;
  if p_thread is not null then
    return query select f.* from public.forum_posts f
      where (f.id = p_thread and f.parent_id is null) or f.parent_id = p_thread order by f.created_at, f.id;
  else
    return query
      with t as (select p.id from public.forum_posts p where p.parent_id is null order by p.last_activity desc limit 50)
      select f.* from public.forum_posts f
      where f.id in (select t.id from t) or f.parent_id in (select t.id from t) order by f.created_at, f.id;
  end if;
end;
$$;
revoke all on function public.forum_read(text, bigint) from public;
grant execute on function public.forum_read(text, bigint) to anon, authenticated;

-- Tells Supabase's API about the new function right away.
notify pgrst, 'reload schema';
