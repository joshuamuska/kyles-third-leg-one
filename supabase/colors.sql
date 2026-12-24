-- Manager colors for the iPhone app: everyone picks his own in Settings, and no two can match.
-- Run once in Supabase's SQL editor, after pins.sql (it uses the PIN check). Safe to run again:
-- colors already picked are kept.
--
-- Every manager has a row from the start (his default), so a default counts as taken too.
-- The color names match SWATCHES in mobile/src/lib/format.ts. Add new ones in both places.

create table if not exists public.manager_colors (
  manager text primary key,
  color text not null unique,
  updated_at timestamptz not null default now()
);
alter table public.manager_colors enable row level security;
revoke all on public.manager_colors from anon, authenticated;
grant select on public.manager_colors to anon, authenticated;
drop policy if exists "anyone can read colors" on public.manager_colors;
create policy "anyone can read colors" on public.manager_colors for select to anon, authenticated using (true);

insert into public.manager_colors (manager, color) values
  ('josh', 'blue'), ('brett', 'orange'), ('kyle', 'purple'), ('tyler', 'green'), ('keith', 'amber'),
  ('cody', 'pink'), ('brandon', 'teal'), ('noah', 'lime'), ('reis', 'rose'), ('brad', 'slate')
on conflict do nothing;

create or replace function public.color_set(p_color text, p_cred text)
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
  if p_color is null or p_color not in (
    'blue', 'orange', 'purple', 'green', 'amber', 'pink', 'teal', 'lime', 'rose', 'slate',
    'sky', 'navy', 'violet', 'magenta', 'maroon', 'coral', 'brown', 'olive') then
    raise exception 'Pick a color from the list.';
  end if;
  insert into public.manager_colors (manager, color) values (v, p_color)
  on conflict (manager) do update set color = excluded.color, updated_at = now();
exception when unique_violation then
  raise exception 'Someone already has that color.';
end;
$$;
revoke all on function public.color_set(text, text) from public;
grant execute on function public.color_set(text, text) to anon, authenticated;
