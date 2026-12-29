# Spec: PostHog Funnel Analytics & WhatsApp Profile Registration

Date: 2026-12-28
Status: Approved for implementation
Scope boundary: Zero paywall, zero paid plans, zero billing screens.

## 1. Objective

Add privacy-compliant PostHog product funnel analytics (with session recording input masking and cookie-consent gating) and Brazilian WhatsApp collection (at email signup, first-access modal for Google OAuth/legacy accounts, and Settings editing) backed by `public.user_profiles` in Supabase, preserving Obsidian Dark + Neon Lime aesthetics (Dark & Light mode).

## 2. Database Schema (`public.user_profiles`)

Migration: `supabase/migrations/0004_user_profiles_rls.sql`
Columns:
- `user_id`: `uuid primary key references auth.users (id) on delete cascade`
- `email`: `text`
- `full_name`: `text`
- `whatsapp`: `text` (digits only with Brazil country code `55`, 12 or 13 digits, e.g. `5561999998888`)
- `utm_source`: `text`
- `created_at`: `timestamptz not null default now()`
- `updated_at`: `timestamptz not null default now()`

Row Level Security:
- Enabled and forced.
- `revoke all from anon, public`; `grant select, insert, update, delete to authenticated, service_role`.
- Four policies (`select`, `insert`, `update`, `delete`) enforcing `(select auth.uid()) = user_id`.
- `DELETE /api/account/delete` also deletes the user's `public.user_profiles` row.

## 3. Module 1: PostHog Funnel Analytics

### 3.1 Initialization & Consent (`src/components/analytics/PostHogProvider.tsx`)
- Uses `NEXT_PUBLIC_POSTHOG_KEY` and `NEXT_PUBLIC_POSTHOG_HOST` (trimmed, default `https://us.i.posthog.com`).
- Safely no-ops with zero errors if `NEXT_PUBLIC_POSTHOG_KEY` is missing or empty.
- Respects `CookieConsentContext` (`hasAnalyticsConsent`):
  - Only initializes PostHog after `hasAnalyticsConsent === true`.
  - Configures `capture_pageview: false` (App Router manual tracking via `<Suspense>`-wrapped `usePathname` + `useSearchParams` compatible with Next.js 16 `cacheComponents: true`), `capture_pageleave: true`, `autocapture: true`, `session_recording: { maskAllInputs: true }`, `person_profiles: "identified_only"`.
  - Revoking cookie consent calls `opt_out_capturing()`, `stopSessionRecording()`, and `reset()`.
- Updates `next.config.ts` CSP (`connect-src` and `script-src`) to allow `https://*.posthog.com`.

### 3.2 Typed Funnel Events (`src/lib/analytics/events.ts` & `src/lib/analytics/utm.ts`)
- Captures `utm_source` from URL on first visit into `sessionStorage` (`cl_utm_source`).
- Exposes `trackEvent`, `identifyAnalyticsUser(userId, { email, whatsapp })`, and `resetAnalyticsUser()` (called on logout and account deletion).
- Funnel events:
  1. `landing_viewed` (includes `utm_source` if present)
  2. `auth_modal_opened` (`{ mode, source }`)
  3. `signup_started` (`{ method: "email" | "google" }`)
  4. `signup_completed` (`{ method: "email" | "google" }`)
  5. `whatsapp_saved` (`{ source: "signup" | "first_access_modal" | "settings" }`)
  6. `onboarding_first_task_created`
  7. `goal_created`
  8. `habit_completed`
  9. `push_prompt_shown`
  10. `push_enabled`
  11. `push_dismissed`
  12. `google_calendar_connected`

## 4. Module 2: WhatsApp Registration & LGPD

### 4.1 Validation & Masking (`src/lib/whatsapp.ts`)
- Live Brazilian mask `(XX) XXXX-XXXX` (10 digits) / `(XX) XXXXX-XXXX` (11 digits).
- Strict validation: 10 or 11 Brazilian local digits (valid DDD 11-99, rejects repeated-digit placeholders).
- Normalized storage format: digits only prefixed with `55` (`55` + 10 or 11 digits).

### 4.2 Signup, First-Access Modal & Settings
- **Email/Password Signup (`AuthScreen.tsx`)**: required **WhatsApp (com DDD)** field with live mask, validation, and discreet LGPD text below (`"Seu número não é compartilhado com terceiros e serve apenas para suporte e comunicados do Creative Life."`). Persists normalized number alongside `email`, `full_name`, and captured `utm_source` in `public.user_profiles` (and in `user_metadata` so email-confirmation flows sync seamlessly on first login).
- **First-Access Modal (`WhatsAppOnboardingModal.tsx`)**: for Google OAuth signups or existing accounts missing `whatsapp` in `public.user_profiles`, opens a crisp 1-step Obsidian + neon-lime modal right after login (`"Informe seu WhatsApp para suporte rápido e novidades do Creative Life."`) with LGPD disclosure, strictly **before** the push notifications auto-prompt (`NotificationsAutoPromptController` waits until the WhatsApp modal is resolved).
- **Settings (`SettingsModal.tsx`)**: displays and allows editing/saving the user's WhatsApp number with the same mask, validation, and LGPD notice.

## 5. Verification
- Missing `NEXT_PUBLIC_POSTHOG_KEY` causes zero errors locally or in build.
- `npx tsc --noEmit`, `npm run lint`, and `npm run build` exit 0 with zero errors.
