-- Creative Life: public.user_workspace schema & Row Level Security (RLS)
-- Apply in Supabase SQL Editor or via Supabase CLI migrations.

create table if not exists public.user_workspace (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.user_workspace enable row level security;
alter table public.user_workspace force row level security;

revoke all on table public.user_workspace from anon, public;
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on table public.user_workspace to authenticated, service_role;

drop policy if exists "Users can select own workspace" on public.user_workspace;
create policy "Users can select own workspace"
  on public.user_workspace
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own workspace" on public.user_workspace;
create policy "Users can insert own workspace"
  on public.user_workspace
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own workspace" on public.user_workspace;
create policy "Users can update own workspace"
  on public.user_workspace
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own workspace" on public.user_workspace;
create policy "Users can delete own workspace"
  on public.user_workspace
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
