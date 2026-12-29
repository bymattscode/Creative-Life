# Implementation Plan: PostHog Funnel Analytics & WhatsApp Profile Registration

Spec: `docs/specs/2026-12-28-posthog-whatsapp/spec.md`

## Phase 1: Schema, CSP & Shared Utilities
- Create `supabase/migrations/0004_user_profiles_rls.sql` with strict RLS for `public.user_profiles`.
- Update `.env.example` with `NEXT_PUBLIC_POSTHOG_KEY` and `NEXT_PUBLIC_POSTHOG_HOST`.
- Update `next.config.ts` CSP (`connect-src` and `script-src`) to allow `https://*.posthog.com`.
- Create `src/lib/whatsapp.ts`, `src/lib/analytics/utm.ts`, `src/lib/analytics/events.ts`, and `src/lib/storage/user-profile-repo.ts`.

## Phase 2: PostHog Provider & Auth/Profile Integration
- Create `src/components/analytics/PostHogProvider.tsx` (consent-gated init, `maskAllInputs: true`, App Router `<Suspense>` pageview tracking) and mount it in `src/components/AppProviders.tsx`.
- Update `src/context/AuthContext.tsx`: load/upsert `public.user_profiles`, expose `userWhatsapp`, `isUserProfileLoaded`, `saveUserWhatsapp`, identify user in PostHog with `{ email, whatsapp }`, reset PostHog on `signOut` / `deleteAccount`, and track `signup_completed` for Google OAuth first logins.
- Update `src/app/api/account/delete/route.ts` to also delete `public.user_profiles`.

## Phase 3: WhatsApp UI & Funnel Event Instrumentation
- Update `src/components/auth/AuthScreen.tsx`: required masked WhatsApp field + LGPD notice on signup; fire `signup_started`, `signup_completed`, `whatsapp_saved`.
- Create `src/components/settings/WhatsAppOnboardingModal.tsx` and mount it in `src/components/CreativeLifeApp.tsx` ahead of `NotificationsAutoPromptController` (blocking push auto-prompt until WhatsApp modal is closed/saved).
- Update `src/components/settings/SettingsModal.tsx`: view/edit WhatsApp number with mask, validation, and LGPD disclosure.
- Instrument remaining funnel events in `LandingPage.tsx`, `CreativeLifeContext.tsx`, `NotificationsModal.tsx`, and `CreativeLifeApp.tsx`.

## Phase 4: T2 Security Review & Verification
- Run adversarial T2 review via `security-reviewer` (LGPD consent gating, PostHog input masking, RLS, no secret leaks, CSP hygiene, SSR/prerender safety).
- Run `/verify-before-done` (`npx tsc --noEmit`, `npm run lint`, `npm run build`).
