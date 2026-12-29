-- Creative Life: public.user_profiles schema & Row Level Security (RLS)
-- Apply in Supabase SQL Editor or via Supabase CLI migrations.

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  whatsapp text,
  utm_source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_profiles_whatsapp_digits check (
    whatsapp is null or whatsapp ~ '^55[1-9][1-9][0-9]{8,9}$'
  )
);

alter table public.user_profiles enable row level security;
alter table public.user_profiles force row level security;

revoke all on table public.user_profiles from anon, public;
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on table public.user_profiles to authenticated, service_role;

drop policy if exists "Users can select own profile" on public.user_profiles;
create policy "Users can select own profile"
  on public.user_profiles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own profile" on public.user_profiles;
create policy "Users can insert own profile"
  on public.user_profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own profile" on public.user_profiles;
create policy "Users can update own profile"
  on public.user_profiles
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own profile" on public.user_profiles;
create policy "Users can delete own profile"
  on public.user_profiles
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
