# Implementation Plan: Web Push Notifications (PWA)

Spec: `docs/specs/2026-12-26-web-push-pwa/spec.md`

## Phase 1: Schema & Environment Documentation
- Create `supabase/migrations/0002_push_subscriptions_rls.sql` defining `public.push_subscriptions` with strict RLS policies.
- Update `.env.example` with placeholders for `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, and `CRON_SECRET`.

## Phase 2: Service Worker & Client Push Utilities
- Update `public/sw.js` (cache `v3`): add `push` and `notificationclick` listeners with safe URL handling and official icons.
- Confirm `src/components/pwa/PwaRegister.tsx` registers `/sw.js` safely without breaking SSR.
- Create `src/lib/push/types.ts` (shared `PushPrefs`, `SerializedPushSubscription`, payload shapes) and `src/lib/push/client.ts` (`urlBase64ToUint8Array`, push support checks, browser subscribe/unsubscribe helpers).

## Phase 3: Server Push Helper & API Routes
- Create `src/lib/push/server.ts` (server-only):
  - Shared `isSameOriginRequest`, `extractBearerToken`, `jsonNoStore`, `verifySupabaseBearerUser`, bounded in-memory rate limiter, `validatePushEndpointUrl`, `normalizePushPrefs`, `normalizeTimezone`, `configureWebPush`, `sendWebPushToSubscription` (returning `expired: true` on 404/410), and `verifyCronSecret` (`timingSafeEqual`).
- Create API route handlers:
  - `src/app/api/push/subscribe/route.ts` (`GET`, `POST`, `DELETE`)
  - `src/app/api/push/preferences/route.ts` (`PATCH`)
  - `src/app/api/push/test/route.ts` (`POST`)
  - `src/app/api/cron/notifications/route.ts` (`GET`)
- Update `src/app/api/account/delete/route.ts` to also delete `push_subscriptions` rows on account deletion.

## Phase 4: UI Integration (Obsidian + Neon Lime)
- Create `src/components/settings/NotificationsModal.tsx` (device enable/disable, iOS Safari standalone notice, 3 preference toggles, "Enviar teste" action, Dark/Light contrast).
- Wire modal open state into `TopNav.tsx` (discreet Bell button + profile menu item) and mount `NotificationsModal` inside `CreativeLifeApp.tsx` (or manage locally inside `TopNav` cleanly alongside `iosInstallOpen`).
- Support `?module=...` query parameter on initial load in `CreativeLifeContext.tsx` so clicking a push notification navigates straight to the target module.

## Phase 5: T2 Adversarial Security Review & Verification
- Audit all new/modified files with `security-reviewer` (secret exposure, SSRF, CSRF, authz, timing attacks, rate limiting, RLS, build safety).
- Run `/verify-before-done` (`npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm audit --omit=dev`).
