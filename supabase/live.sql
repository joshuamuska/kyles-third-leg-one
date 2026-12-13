-- Near-live scores for the iPhone app. Run once in Supabase's SQL editor.
-- One row (id 1) holding this week's league scores as JSON. scripts/live.py writes it every minute
-- during NFL games with the service key; anyone can read it (it's the same scores ESPN shows the
-- league, and the website already publishes them).

create table if not exists public.live_scores (
  id int primary key default 1 check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.live_scores enable row level security;
grant select on public.live_scores to anon, authenticated;
drop policy if exists "anyone can read live scores" on public.live_scores;
create policy "anyone can read live scores" on public.live_scores for select to anon, authenticated using (true);
