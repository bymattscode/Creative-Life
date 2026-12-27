-- Creative Life: public.google_calendar_tokens schema & server-only RLS
-- Tokens are accessed exclusively server-side via service_role.

create table if not exists public.google_calendar_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  google_email text,
  access_token text not null,
  refresh_token text,
  token_expiry timestamptz,
  sync_enabled boolean not null default true,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.google_calendar_tokens enable row level security;
alter table public.google_calendar_tokens force row level security;

revoke all on table public.google_calendar_tokens from anon, public, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.google_calendar_tokens to service_role;
