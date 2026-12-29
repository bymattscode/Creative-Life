# Spec: Mandatory WhatsApp Modal, JSON Backup Import, Demo Removal & Quick Tutorial

Date: 2026-12-28
Status: Approved for implementation

## 1. Objective

Deliver four UX and data-portability upgrades for Creative Life (Obsidian Dark + Neon Lime, Dark & Light mode):
1. Blocking `WhatsappRequiredModal` for authenticated accounts without a valid WhatsApp in `public.user_profiles`.
2. Safe JSON backup import with validation and overwrite confirmation in Settings.
3. Removal of "Carregar dados de demonstração" from Settings (and real-user app menus), preserving `createDemoState` exclusively for the public Landing Page sandbox.
4. Interactive 5-step `QuickTutorialModal` ("Como funciona") shown once to new users strictly after the WhatsApp modal completes, plus on-demand trigger in Settings.

## 2. Detailed Requirements

### 2.1 Blocking `WhatsappRequiredModal` (`src/components/settings/WhatsappRequiredModal.tsx`)
- Add optional `dismissible?: boolean` (default `true`) to `GlassModal.tsx`: when `false`, hides the `X` close button, ignores backdrop clicks, and ignores `Escape`.
- Whenever an authenticated Supabase user enters the app (email/password, Google OAuth, or legacy account) and `public.user_profiles.whatsapp` is empty/null/invalid (or no row exists), immediately block app usage with `WhatsappRequiredModal`:
  - Non-dismissible (`dismissible={false}`, zero `X`, zero "Pular"/"Agora não", zero backdrop/ESC dismiss).
  - Direct copy: `"Falta só um passo: informe seu WhatsApp para liberar seu painel, receber suporte rápido e avisos do Creative Life."` + discreet LGPD privacy notice.
  - Brazilian masked input `(XX) XXXXX-XXXX` validating 10 or 11 local digits (valid DDD 11-99).
  - Primary neon-lime button `"Salvar e continuar"` upserts `public.user_profiles` (`user_id`, normalized `55...` `whatsapp`, `email`, `full_name`, `utm_source`), fires `whatsapp_saved` in PostHog, and releases the app flow (onboarding / tutorial / notifications).
  - Discreet footer action `"Sair da conta"` calling `signOut()` so the user can switch accounts.
- Replaces the old dismissible `WhatsAppOnboardingModal.tsx` (removed).

### 2.2 Import Backup (JSON) (`src/lib/storage/local-storage-repo.ts`, `CreativeLifeContext.tsx`, `SettingsModal.tsx`)
- Add pure validator `parseBackupJson(rawText: string)` in `local-storage-repo.ts`:
  - Rejects files > 5 MB, malformed JSON, and payloads failing `isValidAppState`.
  - Runs `migrateState` to sanitize HTML (`sanitizeNoteHtml`), strip prototype-pollution keys, and normalize schemas cleanly.
- Expose `importBackupState(state: AppState): Promise<{ ok: boolean; error?: string }>` in `CreativeLifeContext.tsx`:
  - Replaces local workspace state (preserving `onboardingCompleted: true`), persists to `localStorage`, and immediately flushes to Supabase `public.user_workspace`.
- In `SettingsModal.tsx` ("Dados e conta"):
  - Place **Importar backup (JSON)** right next to **Exportar backup (JSON)** using a hidden `<input type="file" accept="application/json,.json" />`.
  - On file selection: validate immediately; show friendly error if invalid; if valid, display confirmation `"Isso substituirá seus dados atuais pelo backup selecionado. Deseja continuar?"`.
  - On confirmation: restore state, sync to Supabase immediately, and show `"Backup importado com sucesso!"`.

### 2.3 Remove "Carregar dados de demonstração"
- Remove **Carregar dados de demonstração** and its confirmation state from `SettingsModal.tsx` (and remove `"Carregar demonstração"` from `TopNav.tsx` profile menu).
- Keep the action row in "Dados e conta" clean and aligned: **Exportar backup (JSON)**, **Importar backup (JSON)**, and **Resetar conta**.
- Preserve `createDemoState` exclusively for the public Landing Page `InteractiveSandbox`.

### 2.4 Interactive `QuickTutorialModal` (`src/components/settings/QuickTutorialModal.tsx`)
- 5 concise steps with `1/5`..`5/5` indicator, visual icon header, `Anterior` / `Próximo` / `Começar a usar`, and `Pular`:
  1. **Agenda & Rotina**: tarefas com horário e etiquetas coloridas.
  2. **Metas & Radar**: prazos de 3m/6m/anual, contagem regressiva e submetas direto no card.
  3. **Hábitos Diários**: água, treino, estudos ou hábitos personalizados em 1 clique.
  4. **Alertas & Google Agenda**: notificações Web Push e sincronização com Google Agenda nas Configurações.
  5. **Backup & Segurança**: sincronização na nuvem + exportar/importar backup JSON.
- Add discreet button **Ver tutorial rápido** inside `SettingsModal.tsx`.
- Persist completion per user in `localStorage` (`cl_tutorial_seen:${userId}`).
- Auto-open once for new users **strictly after** `WhatsappRequiredModal` has been completed (and after onboarding and cookie banner), and **before** `NotificationsAutoPromptController` so modals never collide.

## 3. Verification
- Verify blocking behavior for accounts without WhatsApp -> save -> persists to `public.user_profiles` -> unlocks app.
- Verify Export JSON -> Import same JSON round-trip restores state cleanly and rejects invalid JSON.
- `npx tsc --noEmit`, `npm run lint`, and `npm run build` exit 0.
