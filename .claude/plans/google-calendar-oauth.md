# Implementation Plan: Google Calendar OAuth 2.0 & Sync

Spec: `docs/specs/2026-12-26-google-calendar-oauth/spec.md`

## Phase 1: Schema, Migration & Env Template
- Add `supabase/migrations/0003_google_calendar_tokens_rls.sql` (table + strict service_role-only RLS).
- Update `.env.example` with `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` placeholders.
- Add `googleEventId?: string` to `TaskItem` in `src/lib/storage/types.ts` and preserve it in `src/lib/storage/local-storage-repo.ts`.

## Phase 2: Server Helper & API Routes
- Create `src/lib/google-calendar/server.ts` (env cleaning, HMAC OAuth state + HttpOnly cookie helpers, token refresh, Google Calendar v3 native fetch helpers, RRULE & event payload builder).
- Create API routes:
  - `src/app/api/google-calendar/connect/route.ts` (`GET`)
  - `src/app/api/google-calendar/callback/route.ts` (`GET`)
  - `src/app/api/google-calendar/status/route.ts` (`GET`, `PATCH`)
  - `src/app/api/google-calendar/disconnect/route.ts` (`DELETE`)
  - `src/app/api/google-calendar/sync/route.ts` (`POST`)
- Update `src/app/api/account/delete/route.ts` to also delete `google_calendar_tokens`.

## Phase 3: Context Background Auto-Sync & Settings UI
- Add `applyGoogleEventIds(map)` + `googleCalendarSyncEnabled` / `setGoogleCalendarSyncEnabled` + debounced background auto-sync on task mutations (flush cloud workspace -> `POST /api/google-calendar/sync` -> silently apply `taskEventIds`) in `src/context/CreativeLifeContext.tsx`.
- Create `src/components/settings/GoogleCalendarSection.tsx` and mount it inside `src/components/settings/SettingsModal.tsx` directly below **Notificações**.
- Add `?gcal=connected` / `?gcal=error` feedback toast and URL cleanup in `src/components/CreativeLifeApp.tsx`.

## Phase 4: T2 Security Review & Verification
- Run adversarial T2 review via `security-reviewer` (OAuth state/CSRF, open-redirect, secret/token leakage, admin client isolation, rate limits, error handling).
- Run `/verify-before-done` (`npx tsc --noEmit`, `npm run lint`, `npm run build`).
