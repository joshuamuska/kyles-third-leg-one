-- Pick'em for the iPhone app: everyone picks the winner of each league game before the week's
-- first NFL kickoff. Run once in Supabase's SQL editor, after forum.sql and push.sql (it uses the
-- passcode check from those).
--
-- pickem_locks: when each week's picks close. The league bot (scripts/notify.py, with the
--   SUPABASE_SERVICE_KEY secret) writes it from ESPN's game times. Anyone can read it.
-- pickem_picks: the picks. Nobody reads the table directly; the functions below hand out your own
--   picks any time and everyone's once the week is locked, so nobody can copy before kickoff.

create table if not exists public.pickem_locks (
  season int not null,
  week int not null,
  lock_at timestamptz not null,
  primary key (season, week)
);
alter table public.pickem_locks enable row level security;
grant select on public.pickem_locks to anon, authenticated;
drop policy if exists "anyone can read locks" on public.pickem_locks;
create policy "anyone can read locks" on public.pickem_locks for select to anon, authenticated using (true);

create table if not exists public.pickem_picks (
  season int not null,
  week int not null,
  matchup_key text not null,
  manager text not null,
  pick int not null,            -- ESPN team id of the team picked to win
  updated_at timestamptz not null default now(),
  primary key (season, week, matchup_key, manager)
);
alter table public.pickem_picks enable row level security;  -- no policies: functions only
revoke all on public.pickem_picks from anon, authenticated;

create or replace function public.pickem_set(
  p_season int, p_week int, p_key text, p_pick int, p_manager text, p_passcode text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_lock timestamptz;
begin
  if p_manager is null or p_manager not in ('josh','brett','kyle','brandon','keith','brad','reis','noah','tyler','cody') then
    raise exception 'Pick your name from the list.';
  end if;
  if not private.passcode_ok(p_passcode) then
    raise exception 'Wrong passcode.';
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
revoke all on function public.pickem_set(int, int, text, int, text, text) from public;
grant execute on function public.pickem_set(int, int, text, int, text, text) to anon, authenticated;

-- Everyone's picks for weeks that have locked, plus who has picked in the open week (no picks shown).
create or replace function public.pickem_public(p_season int)
returns table (week int, matchup_key text, manager text, pick int)
language sql
stable
security definer
set search_path = ''
as $$
  select p.week, p.matchup_key, p.manager,
         case when l.lock_at <= now() then p.pick else null end
    from public.pickem_picks p
    join public.pickem_locks l on l.season = p.season and l.week = p.week
   where p.season = p_season;
$$;
revoke all on function public.pickem_public(int) from public;
grant execute on function public.pickem_public(int) to anon, authenticated;

-- Your own picks, any time.
create or replace function public.pickem_mine(p_season int, p_manager text, p_passcode text)
returns table (week int, matchup_key text, pick int)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.passcode_ok(p_passcode) then
    raise exception 'Wrong passcode.';
  end if;
  return query select p.week, p.matchup_key, p.pick from public.pickem_picks p
                where p.season = p_season and p.manager = p_manager;
end;
$$;
revoke all on function public.pickem_mine(int, text, text) from public;
grant execute on function public.pickem_mine(int, text, text) to anon, authenticated;
