-- Supabase as the league bot's clock. GitHub's own schedule skips runs when it's busy (on a
-- Sunday it skipped most of them), so Supabase starts the GitHub workflows instead:
--   every hour            the ESPN update (rosters, waivers, recaps)
--   every 10 minutes      the ESPN update and the live-scores job; both check first whether an
--                         NFL game is near (scripts/game_time.py) and stop right away if not
-- It needs a GitHub token that can start this repository's workflows: a fine-grained token with
-- access to joshuamuska/kyles-third-leg-one only and "Actions: Read and write". Paste it between
-- the quotes below (and nowhere else). The token is stored in Supabase's encrypted Vault.
-- Run once in the SQL editor. Run it again with a new token when the token expires.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $$
declare v_token text := 'PASTE_GITHUB_TOKEN_HERE';
begin
  if v_token = 'PASTE_GITHUB_TOKEN_HERE' or v_token = '' then
    raise exception 'Paste the GitHub token into this file first (line 15).';
  end if;
  if exists (select 1 from vault.secrets where name = 'k3l_github_token') then
    perform vault.update_secret((select id from vault.secrets where name = 'k3l_github_token'), v_token);
  else
    perform vault.create_secret(v_token, 'k3l_github_token', 'Starts the Kyle''s 3rd Leg GitHub workflows');
  end if;
end $$;

-- Start one GitHub workflow (by file name) with optional inputs.
create or replace function private.github_dispatch(p_workflow text, p_inputs jsonb default '{}'::jsonb)
returns bigint
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := 'https://api.github.com/repos/joshuamuska/kyles-third-leg-one/actions/workflows/' || p_workflow || '/dispatches',
    body := jsonb_build_object('ref', 'main', 'inputs', p_inputs),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'k3l_github_token'),
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'kyles-3rd-leg-timer',
      'Content-Type', 'application/json')
  );
$$;
revoke all on function private.github_dispatch(text, jsonb) from public, anon, authenticated;

-- The schedules (times are UTC; running this again just updates them).
select cron.schedule('k3l-hourly-update', '17 * * * *',
  $$ select private.github_dispatch('update.yml', '{"schedule": "17 * * * *"}'::jsonb) $$);
select cron.schedule('k3l-game-check', '*/10 * * * *',
  $$ select private.github_dispatch('update.yml', '{"schedule": "*/10 * * * *"}'::jsonb);
     select private.github_dispatch('live.yml'); $$);

-- To check it's working later: the last few calls GitHub answered (204 means started).
--   select status_code, created from net._http_response order by created desc limit 5;
-- To turn it off:
--   select cron.unschedule('k3l-hourly-update'); select cron.unschedule('k3l-game-check');
