# Spec: Google Calendar Integration (OAuth 2.0 + Calendar API v3)

Date: 2026-12-26
Status: Approved for implementation

## 1. Objective

Integrate real two-way-safe task publishing with Google Calendar (OAuth 2.0 + Calendar API v3 using native `fetch`, zero `googleapis` dependency) inside Creative Life so authenticated users can connect their Google account, manually or automatically synchronize dated/timed tasks to their `primary` Google Calendar without duplicates, and disconnect cleanly at any time.

## 2. Database Schema (`public.google_calendar_tokens`)

Verified existing table columns:
- `user_id` (`uuid primary key references auth.users(id) on delete cascade`)
- `google_email` (`text`)
- `access_token` (`text not null`)
- `refresh_token` (`text`)
- `token_expiry` (`timestamptz`)
- `sync_enabled` (`boolean not null default true`)
- `last_synced_at` (`timestamptz`)
- `created_at` (`timestamptz not null default now()`)
- `updated_at` (`timestamptz not null default now()`)

Security model:
- RLS enabled and forced; `revoke all from anon, public, authenticated`; `grant select, insert, update, delete to service_role` (only server-side `createAdminSupabaseClient()` ever reads or writes tokens; browser clients never have direct access to `access_token` or `refresh_token`).
- Migration documented in `supabase/migrations/0003_google_calendar_tokens_rls.sql`.

## 3. Server Helper (`src/lib/google-calendar/server.ts`)

Server-only module (never imported in client code):
- Sanitizes `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` with `cleanEnvValue` (`trim()` + strip accidental wrapping quotes).
- Signs and verifies OAuth `state` tokens using HMAC-SHA256 (`CRON_SECRET` / `GOOGLE_CLIENT_SECRET`) with `crypto.timingSafeEqual`, 10-minute expiration, and paired `HttpOnly; SameSite=Lax` cookie `cl_gcal_oauth_state` to prevent Login-CSRF and OAuth code injection.
- Reads and updates `public.google_calendar_tokens` exclusively via `createAdminSupabaseClient()` after validating the caller via `verifySupabaseBearerUser(request)`.
- Automatically refreshes `access_token` via `POST https://oauth2.googleapis.com/token` (`grant_type=refresh_token`) whenever fewer than 5 minutes remain before `token_expiry` (or once on HTTP 401 from Calendar API), persisting updated `access_token`, `token_expiry`, and `updated_at` (plus rotated `refresh_token` if returned).
- Never exposes `access_token` or `refresh_token` in JSON responses or `console.error` logs.
- Logs structured errors via `console.error` and returns human-readable `{ ok: false, error }` messages.

## 4. API Routes (`/api/google-calendar/*`, no `export const runtime`, `Cache-Control: no-store`)

1. `GET /api/google-calendar/connect`:
   - Authenticates user via Bearer JWT (`verifySupabaseBearerUser`).
   - Generates HMAC-signed `state` bound to `user_id` + nonce, sets `HttpOnly; SameSite=Lax; Path=/api/google-calendar/callback; Max-Age=600` cookie (`Secure` in prod).
   - Builds Google OAuth2 consent URL with `scope=https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email`, `access_type=offline`, `prompt=consent`, `response_type=code`.
   - Returns `{ ok: true, authUrl }` when called with `?mode=json` or `Accept: application/json`; otherwise responds `302` redirect to `authUrl`.
2. `GET /api/google-calendar/callback`:
   - Validates `state` signature, expiration, and exact match with `cl_gcal_oauth_state` cookie (`timingSafeEqual`).
   - Exchanges `code` at `https://oauth2.googleapis.com/token`.
   - Fetches Google email from `https://www.googleapis.com/oauth2/v2/userinfo`.
   - Upserts `public.google_calendar_tokens` (`user_id`, `google_email`, `access_token`, `refresh_token`, `token_expiry`, `sync_enabled`, `updated_at`), preserving an existing `refresh_token` if Google omits it on re-consent.
   - Clears `cl_gcal_oauth_state` cookie and redirects to `/?gcal=connected` (or `/?gcal=error` on failure).
3. `GET /api/google-calendar/status`:
   - Authenticates user via Bearer JWT; reads `google_email`, `sync_enabled`, `last_synced_at` via admin client.
   - Returns `{ ok: true, configured, connected, googleEmail, syncEnabled, lastSyncedAt }` (never tokens).
4. `PATCH /api/google-calendar/status`:
   - CSRF check (`isSameOriginRequest`), rate limit, Bearer JWT auth.
   - Updates `sync_enabled` and `updated_at` for the authenticated user.
5. `DELETE /api/google-calendar/disconnect`:
   - CSRF check, rate limit, Bearer JWT auth.
   - Revokes token via `POST https://oauth2.googleapis.com/revoke` (best-effort) and deletes the row from `public.google_calendar_tokens`.
6. `POST /api/google-calendar/sync`:
   - CSRF check, rate limit (15/10min per user), Bearer JWT auth.
   - Reads `public.user_workspace` (`state.tasks`) and refreshes Google token if needed.
   - Lists existing Creative Life events via `GET /calendar/v3/calendars/primary/events?privateExtendedProperty=source%3Dcreative-life&maxResults=250` to deduplicate by `creativeLifeTaskId` and detect removed tasks cleanly.
   - For each task with `dateKey` (timed event with `dateTime` + `timeZone` when `time` is set, or all-day `date` event when only `dateKey` is set; plus RRULE when `recurrence.type !== "none"`):
     - Skips creating brand-new events for already-completed non-recurring tasks.
     - Updates already-synced completed tasks with `✓ ` prefix and `transparency: "transparent"`.
     - Creates new events (tagging `extendedProperties.private = { source: "creative-life", creativeLifeTaskId: task.id }`) or updates existing events by `googleEventId`, saving `googleEventId` onto the task in `public.user_workspace`.
   - Deletes Google Calendar events belonging to Creative Life whose task was deleted or had its date cleared (treating 404/410 as already deleted).
   - Updates `last_synced_at` in `public.google_calendar_tokens` and persists updated `googleEventId` mappings in `public.user_workspace`.
   - Returns `{ ok: true, created, updated, deleted, syncedAt, taskEventIds }`.

## 5. Data Model & Client UI

- Add optional `googleEventId?: string` to `TaskItem` in `src/lib/storage/types.ts` (preserved across `migrateState`).
- Add `GoogleCalendarSection` inside `SettingsModal.tsx` directly below **Notificações** (Obsidian + neon-lime aesthetic, Dark & Light mode):
  - Disconnected: short description + `"Conectar Google Agenda"` button.
  - Connected: connected Google email, formatted last sync timestamp, `"Sincronização automática"` switch, `"Sincronizar agora"` button with summary feedback, discreet `"Desconectar"` button.
- Background debounced auto-sync (~2s) when `syncEnabled` is true and a dated/timed task is created, edited, completed, or deleted (flushing cloud workspace first, then syncing without blocking UI or causing sync loops).
- Detect `?gcal=connected` / `?gcal=error` in `CreativeLifeApp.tsx`, display a discreet confirmation toast, and clean the URL query param via `history.replaceState`.
- Update `DELETE /api/account/delete` to also clean up `public.google_calendar_tokens`.

## 6. Acceptance Criteria
- Zero leakage of `GOOGLE_CLIENT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `access_token`, or `refresh_token` to client bundle, API responses, or logs.
- `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass with exit code 0.
