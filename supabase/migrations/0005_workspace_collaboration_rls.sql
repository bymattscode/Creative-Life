-- Creative Life: Collaborative area-based workspace sharing & activity log
-- Idempotent migration aligned with production Supabase schema.

create table if not exists public.workspace_shares (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  member_id uuid references auth.users (id) on delete cascade,
  member_email text,
  invite_token text not null unique,
  role text not null default 'viewer' check (role in ('viewer', 'editor')),
  allowed_modules text[] not null default array['week']::text[],
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspace_shares_non_empty_modules check (
    cardinality(allowed_modules) >= 1
  )
);

create index if not exists idx_workspace_shares_owner_status
  on public.workspace_shares (owner_id, status);

create index if not exists idx_workspace_shares_member_status
  on public.workspace_shares (member_id, status);

create index if not exists idx_workspace_shares_invite_token
  on public.workspace_shares (invite_token);

create table if not exists public.workspace_activity_log (
  id uuid primary key default gen_random_uuid(),
  workspace_owner_id uuid not null references auth.users (id) on delete cascade,
  actor_id uuid not null references auth.users (id) on delete cascade,
  actor_name text not null,
  module text not null,
  action text not null,
  entity_title text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_workspace_activity_log_owner_created
  on public.workspace_activity_log (workspace_owner_id, created_at desc);

create index if not exists idx_workspace_activity_log_owner_actor_created
  on public.workspace_activity_log (workspace_owner_id, actor_id, created_at desc);

-- Enable and enforce RLS on collaboration tables
alter table public.workspace_shares enable row level security;
alter table public.workspace_shares force row level security;

alter table public.workspace_activity_log enable row level security;
alter table public.workspace_activity_log force row level security;

revoke all on table public.workspace_shares from anon, public;
revoke all on table public.workspace_activity_log from anon, public;
revoke insert, update, delete on table public.workspace_shares from authenticated;
revoke insert, update, delete on table public.workspace_activity_log from authenticated;

grant usage on schema public to authenticated, service_role;
grant select on table public.workspace_shares to authenticated;
grant select, insert, update, delete on table public.workspace_shares to service_role;
grant select on table public.workspace_activity_log to authenticated;
grant select, insert, update, delete on table public.workspace_activity_log to service_role;

-- Idempotent integrity constraints on workspace_shares
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'workspace_shares_allowed_modules_valid'
      and conrelid = 'public.workspace_shares'::regclass
  ) then
    alter table public.workspace_shares
      add constraint workspace_shares_allowed_modules_valid
      check (
        allowed_modules <@ array['week','content','goals','notes','habits','reading']::text[]
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'workspace_shares_no_self_share'
      and conrelid = 'public.workspace_shares'::regclass
  ) then
    alter table public.workspace_shares
      add constraint workspace_shares_no_self_share
      check (member_id is null or owner_id <> member_id);
  end if;
end $$;

-- workspace_shares RLS policies (mutations exclusively via server /api/* using service_role)
drop policy if exists "Owners and members can view their shares" on public.workspace_shares;
create policy "Owners and members can view their shares"
  on public.workspace_shares
  for select
  to authenticated
  using (
    (select auth.uid()) = owner_id
    or (select auth.uid()) = member_id
  );

drop policy if exists "Owners can create workspace shares" on public.workspace_shares;
drop policy if exists "Owners can update workspace shares" on public.workspace_shares;
drop policy if exists "Owners or members can delete workspace shares" on public.workspace_shares;

-- workspace_activity_log RLS policies (mutations exclusively via server /api/* using service_role)
drop policy if exists "Workspace participants can view activity log" on public.workspace_activity_log;
create policy "Workspace participants can view activity log"
  on public.workspace_activity_log
  for select
  to authenticated
  using (
    (select auth.uid()) = workspace_owner_id
    or exists (
      select 1
      from public.workspace_shares ws
      where ws.owner_id = workspace_activity_log.workspace_owner_id
        and ws.member_id = (select auth.uid())
        and ws.status = 'accepted'
        and (
          workspace_activity_log.module = 'workspace'
          or workspace_activity_log.module = any(ws.allowed_modules)
        )
    )
  );

drop policy if exists "Workspace owners and editors can insert activity log" on public.workspace_activity_log;

-- Enable Supabase Realtime publication for user_workspace and workspace_activity_log (idempotent)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'user_workspace'
    ) then
      alter publication supabase_realtime add table public.user_workspace;
    end if;

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'workspace_activity_log'
    ) then
      alter publication supabase_realtime add table public.workspace_activity_log;
    end if;
  end if;
end $$;
