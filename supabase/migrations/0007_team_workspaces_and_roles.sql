-- Creative Life: Isolated Team Workspaces, Role Hierarchy & Real Profile Avatars
-- Idempotent migration. Apply in Supabase SQL Editor.

-- 1. Store real profile avatar URLs in public.user_profiles
alter table public.user_profiles
  add column if not exists avatar_url text;

-- 2. Isolated team workspaces (never touches public.user_workspace personal data)
create table if not exists public.team_workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  allowed_modules text[] not null default array['week']::text[],
  status text not null default 'active',
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint team_workspaces_name_len check (
    char_length(btrim(name)) between 1 and 80
  ),
  constraint team_workspaces_status_valid check (
    status in ('active', 'archived')
  ),
  constraint team_workspaces_modules_non_empty check (
    cardinality(allowed_modules) >= 1
  ),
  constraint team_workspaces_modules_valid check (
    allowed_modules <@ array['week','content','goals','notes','habits','reading']::text[]
  )
);

create index if not exists idx_team_workspaces_owner_status
  on public.team_workspaces (owner_id, status);

create index if not exists idx_team_workspaces_status_updated
  on public.team_workspaces (status, updated_at desc);

-- 3. Team members, role hierarchy (owner > admin > editor > member) and invites
create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.team_workspaces (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  invited_email text,
  invite_token text not null unique,
  role text not null default 'member',
  allowed_modules text[] not null default array['week']::text[],
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint team_members_role_valid check (
    role in ('owner', 'admin', 'editor', 'member')
  ),
  constraint team_members_status_valid check (
    status in ('pending', 'accepted', 'revoked')
  ),
  constraint team_members_modules_non_empty check (
    cardinality(allowed_modules) >= 1
  ),
  constraint team_members_modules_valid check (
    allowed_modules <@ array['week','content','goals','notes','habits','reading']::text[]
  )
);

create index if not exists idx_team_members_team_status
  on public.team_members (team_id, status);

create index if not exists idx_team_members_user_status
  on public.team_members (user_id, status);

create index if not exists idx_team_members_invite_token
  on public.team_members (invite_token);

create unique index if not exists uq_team_members_accepted_user
  on public.team_members (team_id, user_id)
  where status = 'accepted' and user_id is not null;

-- 4. Team-scoped activity log and comments
create table if not exists public.team_activity_log (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.team_workspaces (id) on delete cascade,
  actor_id uuid not null references auth.users (id) on delete cascade,
  actor_name text not null,
  actor_avatar_url text,
  module text not null,
  action text not null,
  entity_title text not null,
  entity_id text,
  entry_type text not null default 'log',
  details text,
  created_at timestamptz not null default now(),
  constraint team_activity_log_entry_type_valid check (
    entry_type in ('log', 'comment')
  )
);

create index if not exists idx_team_activity_log_team_created
  on public.team_activity_log (team_id, created_at desc);

create index if not exists idx_team_activity_log_team_entity_created
  on public.team_activity_log (team_id, entity_id, created_at desc)
  where entity_id is not null;

-- 5. Hardened Row Level Security (SELECT for authenticated, writes exclusively via service_role APIs)
alter table public.team_workspaces enable row level security;
alter table public.team_workspaces force row level security;

alter table public.team_members enable row level security;
alter table public.team_members force row level security;

alter table public.team_activity_log enable row level security;
alter table public.team_activity_log force row level security;

revoke all on table public.team_workspaces from anon, public;
revoke all on table public.team_members from anon, public;
revoke all on table public.team_activity_log from anon, public;

grant usage on schema public to authenticated, service_role;

-- team_workspaces holds full JSONB across modules; keep reads/writes strictly server-only via service_role APIs
-- to enforce allowed_modules isolation per member.
grant select, insert, update, delete on table public.team_workspaces to service_role;

grant select on table public.team_members to authenticated;
grant select, insert, update, delete on table public.team_members to service_role;

grant select on table public.team_activity_log to authenticated;
grant select, insert, update, delete on table public.team_activity_log to service_role;

drop policy if exists "Team participants can view team workspaces" on public.team_workspaces;

drop policy if exists "Team participants can view own or team memberships" on public.team_members;
create policy "Team participants can view own or team memberships"
  on public.team_members
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
  );

drop policy if exists "Team participants can view team activity log" on public.team_activity_log;
create policy "Team participants can view team activity log"
  on public.team_activity_log
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.team_workspaces tw
      where tw.id = team_activity_log.team_id
        and tw.owner_id = (select auth.uid())
    )
    or exists (
      select 1
      from public.team_members tm
      where tm.team_id = team_activity_log.team_id
        and tm.user_id = (select auth.uid())
        and tm.status = 'accepted'
        and (
          team_activity_log.module = 'workspace'
          or team_activity_log.module = any(tm.allowed_modules)
        )
    )
  );

-- 6. Atomic ownership transfer RPC (service_role only)
create or replace function public.transfer_team_ownership(
  p_team_id uuid,
  p_actor_id uuid,
  p_target_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team record;
  v_target record;
  v_prev_owner_row_id uuid;
  v_now timestamptz := now();
begin
  if p_actor_id = p_target_user_id then
    raise exception 'ALREADY_OWNER';
  end if;

  select id, owner_id, status, allowed_modules
    into v_team
    from public.team_workspaces
   where id = p_team_id
   for update;

  if not found then
    raise exception 'TEAM_NOT_FOUND';
  end if;

  if v_team.owner_id <> p_actor_id then
    raise exception 'NOT_OWNER';
  end if;

  if v_team.status <> 'active' then
    raise exception 'TEAM_ARCHIVED';
  end if;

  select id
    into v_target
    from public.team_members
   where team_id = p_team_id
     and user_id = p_target_user_id
     and status = 'accepted'
   for update;

  if not found then
    raise exception 'TARGET_NOT_ACCEPTED';
  end if;

  update public.team_workspaces
     set owner_id = p_target_user_id,
         updated_at = v_now
   where id = p_team_id
     and owner_id = p_actor_id;

  update public.team_members
     set role = 'owner',
         allowed_modules = v_team.allowed_modules,
         updated_at = v_now
   where id = v_target.id
     and team_id = p_team_id;

  select id
    into v_prev_owner_row_id
    from public.team_members
   where team_id = p_team_id
     and user_id = p_actor_id
     and status = 'accepted'
   for update;

  if found then
    update public.team_members
       set role = 'admin',
           allowed_modules = v_team.allowed_modules,
           updated_at = v_now
     where id = v_prev_owner_row_id
       and team_id = p_team_id;
  else
    insert into public.team_members (
      team_id,
      user_id,
      invited_email,
      invite_token,
      role,
      allowed_modules,
      status,
      created_at,
      updated_at
    )
    values (
      p_team_id,
      p_actor_id,
      null,
      replace(gen_random_uuid()::text, '-', ''),
      'admin',
      v_team.allowed_modules,
      'accepted',
      v_now,
      v_now
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'new_owner_id', p_target_user_id
  );
end;
$$;

revoke all on function public.transfer_team_ownership(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.transfer_team_ownership(uuid, uuid, uuid) to service_role;

-- 7. Enable Supabase Realtime publication only for team_members and team_activity_log (never team_workspaces)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'team_workspaces'
    ) then
      alter publication supabase_realtime drop table public.team_workspaces;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'team_members'
    ) then
      alter publication supabase_realtime add table public.team_members;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'team_activity_log'
    ) then
      alter publication supabase_realtime add table public.team_activity_log;
    end if;
  end if;
end $$;
