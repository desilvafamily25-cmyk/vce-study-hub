-- VCE Study Hub – Supabase schema
-- Run once in your Supabase project: Dashboard → SQL Editor → New query → paste → Run.
-- Each signed-in user gets exactly one row holding their study data.
-- Row Level Security guarantees a user can only ever read or write their own row,
-- which is what makes it safe to use the public anon/publishable key in the browser.

create table if not exists public.study_data (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb       not null,
  updated_at timestamptz not null default now()
);

alter table public.study_data enable row level security;

drop policy if exists "Users read own study data"   on public.study_data;
drop policy if exists "Users insert own study data" on public.study_data;
drop policy if exists "Users update own study data" on public.study_data;
drop policy if exists "Users delete own study data" on public.study_data;

create policy "Users read own study data"   on public.study_data for select using  ((select auth.uid()) = user_id);
create policy "Users insert own study data" on public.study_data for insert with check ((select auth.uid()) = user_id);
create policy "Users update own study data" on public.study_data for update using  ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete own study data" on public.study_data for delete using  ((select auth.uid()) = user_id);

-- Anonymous (signed-out) visitors get nothing.
revoke all on public.study_data from anon;
grant select, insert, update, delete on public.study_data to authenticated;
