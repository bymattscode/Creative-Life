-- Creative Life: Structured entity activity log & comments support
-- Idempotent migration for public.workspace_activity_log.

alter table public.workspace_activity_log
  add column if not exists entity_id text,
  add column if not exists entry_type text not null default 'log',
  add column if not exists details text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'workspace_activity_log_entry_type_valid'
      and conrelid = 'public.workspace_activity_log'::regclass
  ) then
    alter table public.workspace_activity_log
      add constraint workspace_activity_log_entry_type_valid
      check (entry_type in ('log', 'comment'));
  end if;
end $$;

create index if not exists idx_workspace_activity_log_owner_entity_created
  on public.workspace_activity_log (workspace_owner_id, entity_id, created_at desc)
  where entity_id is not null;
