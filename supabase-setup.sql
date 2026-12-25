-- FocusForge — run ONCE in Supabase Dashboard → SQL Editor → Run
-- Sets up: (1) synced data table with private Sync Code security,
--          (2) public bucket that hosts the app files so any device opens one URL.

create table if not exists public.ff_sync (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.ff_sync enable row level security;

drop policy if exists "ff_read_own" on public.ff_sync;
drop policy if exists "ff_insert_own" on public.ff_sync;
drop policy if exists "ff_update_own" on public.ff_sync;

create policy "ff_read_own" on public.ff_sync
  for select to anon
  using (id = current_setting('request.headers', true)::jsonb ->> 'x-ff-code');

create policy "ff_insert_own" on public.ff_sync
  for insert to anon
  with check (id = current_setting('request.headers', true)::jsonb ->> 'x-ff-code');

create policy "ff_update_own" on public.ff_sync
  for update to anon
  using (id = current_setting('request.headers', true)::jsonb ->> 'x-ff-code')
  with check (id = current_setting('request.headers', true)::jsonb ->> 'x-ff-code');

-- Public app hosting bucket
insert into storage.buckets (id, name, public)
values ('focusforge', 'focusforge', true)
on conflict (id) do update set public = true;

drop policy if exists "ff_app_read" on storage.objects;
create policy "ff_app_read" on storage.objects
  for select to anon using (bucket_id = 'focusforge');

drop policy if exists "ff_app_write" on storage.objects;
create policy "ff_app_write" on storage.objects
  for insert to anon with check (bucket_id = 'focusforge');

drop policy if exists "ff_app_update" on storage.objects;
create policy "ff_app_update" on storage.objects
  for update to anon using (bucket_id = 'focusforge') with check (bucket_id = 'focusforge');
