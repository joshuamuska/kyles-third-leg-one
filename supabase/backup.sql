-- Weekly backup: one function that returns everything only Supabase has, for the private backup repo
-- (setup/backup). Run once in Supabase's SQL editor. Safe to run again.
-- Only the service role key can call it. The app, the website and the league's PINs can't.
-- Left out on purpose: PINs, the league passcode and phones' notification codes. Those can be set up again.

create or replace function public.backup_all() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_out jsonb := '{}';
  v_rows jsonb;
  t text;
begin
  foreach t in array array['public.forum_posts', 'public.pickem_locks', 'public.pickem_picks', 'public.bank_entries',
    'public.manager_colors', 'private.chat_moderators', 'private.chat_blocks', 'private.chat_reports', 'private.chat_blocked_words'] loop
    if to_regclass(t) is not null then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from %s x', t) into v_rows;
      v_out := v_out || jsonb_build_object(t, v_rows);
    end if;
  end loop;
  return v_out;
end;
$$;
revoke all on function public.backup_all() from public, anon, authenticated;
grant execute on function public.backup_all() to service_role;

notify pgrst, 'reload schema';
