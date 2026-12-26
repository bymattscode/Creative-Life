# Spec: Web Push Notifications (PWA) for Creative Life

Date: 2026-12-26
Status: Approved for implementation

## 1. Objective

Enable reliable, privacy-respecting Web Push notifications in the Creative Life PWA (Next.js 16 App Router + Supabase + Vercel) so signed-in users receive timely reminders on mobile and desktop for scheduled tasks, daily habits, and hydration goals without exposing server secrets to the client.

## 2. Architecture & Data Contract

### 2.1 Database Table (`public.push_subscriptions`)
Migration: `supabase/migrations/0002_push_subscriptions_rls.sql`
Columns:
- `id`: `uuid primary key default gen_random_uuid()`
- `user_id`: `uuid not null references auth.users (id) on delete cascade`
- `endpoint`: `text not null`
- `p256dh`: `text not null`
- `auth`: `text not null`
- `prefs`: `jsonb not null default '{"tasks": true, "habits": true, "water": true}'::jsonb`
- `timezone`: `text not null default 'America/Sao_Paulo'`
- `last_notified`: `jsonb not null default '{}'::jsonb`
- `created_at`: `timestamptz not null default now()`
- `updated_at`: `timestamptz not null default now()`
- Unique constraint: `unique (user_id, endpoint)`

Row Level Security:
- Enabled and forced.
- `revoke all from anon, public`; `grant select, insert, update, delete to authenticated`.
- Four policies (`select`, `insert`, `update`, `delete`) enforcing `(select auth.uid()) = user_id`.

### 2.2 Service Worker (`public/sw.js`)
- Bump `CACHE_NAME` to `creative-life-static-v3`.
- Preserve all existing Supabase/API/Auth/OAuth bypasses and caching behavior.
- Listen to `push`: parse JSON payload (`{ title, body, url, tag, icon, badge }`) with safe fallback if non-JSON; display notification via `self.registration.showNotification` using official app icon (`/icons/icon-192.png`) and badge (`/logo-icon.png`) and `data: { url }`.
- Listen to `notificationclick`: close notification, sanitize `data.url` to same-origin relative path (default `/`), focus an existing same-origin client window and navigate if supported, or open a new window via `clients.openWindow`.

### 2.3 API Routes (Server-only, `Cache-Control: no-store`, no `export const runtime`)
1. `GET /api/push/subscribe`:
   - Authenticates caller via Bearer JWT (`supabase.auth.getUser`).
   - Returns `{ ok: true, configured: boolean, subscriptionsCount: number, endpointRegistered: boolean, prefs: PushPrefs }` (optional `?endpoint=...` check).
2. `POST /api/push/subscribe`:
   - CSRF check (`isSameOriginRequest`), per-user rate limit, Bearer JWT auth via Supabase.
   - Validates `{ subscription: { endpoint, keys: { p256dh, auth } }, prefs, timezone }`:
     - `endpoint` must be valid `https:` URL and not localhost/private IP (SSRF protection).
     - `p256dh` and `auth` must be non-empty base64url strings within safe length bounds.
     - `timezone` validated via `Intl.DateTimeFormat` (fallback `America/Sao_Paulo`).
   - Persists subscription for `verifiedUser.id` via RLS client (select existing `(user_id, endpoint)` then update or insert so it works regardless of unique index shape).
3. `DELETE /api/push/subscribe`:
   - CSRF check, Bearer JWT auth.
   - Accepts optional `{ endpoint?: string }` in JSON body or query param `endpoint`:
     - If `endpoint` provided, deletes that device's row for `verifiedUser.id`.
     - If omitted, deletes all rows for `verifiedUser.id`.
4. `PATCH /api/push/preferences`:
   - CSRF check, Bearer JWT auth.
   - Validates `{ prefs: { tasks?: boolean, habits?: boolean, water?: boolean }, timezone?: string }`.
   - Updates `prefs` (and optional `timezone`) on all `push_subscriptions` belonging to `verifiedUser.id`.
5. `POST /api/push/test`:
   - CSRF check, per-user rate limit (max 5/10min), Bearer JWT auth.
   - Loads user's subscription(s) (preferring optional `{ endpoint }` in body, else all devices for that user).
   - Sends Web Push notification: title `"Creative Life"`, body `"Tudo pronto! Suas notificações estão ativas no celular."` via `web-push` configured with `VAPID_SUBJECT`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`.
   - Auto-deletes subscriptions returning HTTP `404` or `410`.
6. `GET /api/cron/notifications`:
   - Protected by constant-time comparison against `Authorization: Bearer ${process.env.CRON_SECRET}` (returns `401` on invalid/missing token, `503` if `CRON_SECRET` is unset).
   - Uses Supabase admin client (`SUPABASE_SERVICE_ROLE_KEY`) to read `public.push_subscriptions` and corresponding `public.user_workspace` rows.
   - Evaluates each user's timezone (`Intl.DateTimeFormat`) and `last_notified` map (pruning stale keys older than 7 days):
     - **Tasks (`prefs.tasks`)**: pending tasks occurring today (`doesTaskOccurOnDate` + `!isTaskCompletedOnDate`) with `HH:mm` within `[nowMinutes, nowMinutes + 15]`, deduped by `task:<taskId>:<dateKey>`.
     - **Habits (`prefs.habits`)**: at local hour `20` (20:00..20:59) if any non-hidden habit is still incomplete today, deduped by `habits:<dateKey>`.
     - **Water (`prefs.water`)**: at local hour `15` (15:00..15:59) if water intake today is below 50% of daily target, deduped by `water:<dateKey>`.
   - Sends notifications via `web-push`, updates `last_notified` on successful delivery, and deletes expired subscriptions returning HTTP `404` or `410`.
   - Returns concise non-PII summary JSON (`{ ok: true, checked, sent, removedExpired, skipped }`).

### 2.4 Client UI (Obsidian + Neon Lime)
- Discreet Bell button in `TopNav` (hidden in sandbox mode) with neon-lime active dot when notifications are enabled on this device, plus `"Notificações"` shortcut in the profile dropdown menu.
- Dedicated `NotificationsModal` (using `GlassModal`, Obsidian glass + neon lime, Dark & Light mode):
  - Master switch to activate/deactivate push notifications on the current device (requests permission, waits for `navigator.serviceWorker.ready`, converts `NEXT_PUBLIC_VAPID_PUBLIC_KEY` via `urlBase64ToUint8Array`, subscribes with `userVisibleOnly: true`, syncs with `/api/push/subscribe`).
  - iOS/Safari non-standalone warning: `"No iPhone, adicione o Creative Life à Tela de Início para ativar notificações."`
  - Individual Obsidian + neon-lime switches:
    - `Tarefas com horário` (alerta nos 15 min anteriores)
    - `Lembrete de hábitos` (resumo às 20h se houver pendentes)
    - `Meta de água` (lembrete às 15h se abaixo de 50%)
  - `"Enviar teste"` button calling `POST /api/push/test` with loading spinner and status feedback.
  - Clear handling for denied permission, unsupported browser, offline/local mode, or missing VAPID key.

## 3. Security & Acceptance Criteria
- Zero leakage of `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY`, or `CRON_SECRET` to client bundle or logs.
- All `/api/push/*` routes enforce Bearer JWT via `auth.getUser`, same-origin CSRF check, endpoint SSRF validation, and `Cache-Control: no-store`.
- `/api/cron/notifications` enforces constant-time Bearer `CRON_SECRET` check (`401` on mismatch).
- `DELETE /api/account/delete` also deletes `public.push_subscriptions` rows for the deleted user.
- `npx tsc --noEmit`, `npm run lint`, and `npm run build` exit 0 with zero errors.
