# Implementation Plan: Mandatory WhatsApp Modal, JSON Import, Demo Removal & Quick Tutorial

Spec: `docs/specs/2026-12-28-whatsapp-backup-tutorial/spec.md`

## Phase 1: Modal Primitive & Backup Validation
- Update `src/components/ui/GlassModal.tsx`: add optional `dismissible?: boolean` (default `true`).
- Update `src/lib/storage/local-storage-repo.ts`: export `parseBackupJson(rawText: string)` with 5 MB guard, strict `isValidAppState`, and `migrateState` sanitization.
- Update `src/context/CreativeLifeContext.tsx`: add `importBackupState`, `isTutorialOpen` / `setIsTutorialOpen`, and remove unused `loadDemoData` from settings/nav surfaces.

## Phase 2: Blocking `WhatsappRequiredModal` & `QuickTutorialModal`
- Create `src/components/settings/WhatsappRequiredModal.tsx` (non-dismissible, masked WhatsApp input, LGPD notice, "Salvar e continuar", discreet "Sair da conta") and remove old `WhatsAppOnboardingModal.tsx`.
- Create `src/components/settings/QuickTutorialModal.tsx` (5 interactive steps, `1/5` indicator, `Anterior` / `Próximo` / `Começar a usar` / `Pular`).
- Update `src/components/CreativeLifeApp.tsx` to enforce strict sequencing: `WhatsappRequiredModal` (blocking) -> Onboarding -> `QuickTutorialModal` (once for new users) -> `NotificationsAutoPromptController`.

## Phase 3: Settings Cleanup & Import UI
- Update `src/components/settings/SettingsModal.tsx`:
  - Remove "Carregar dados de demonstração".
  - Add **Importar backup (JSON)** next to **Exportar backup (JSON)** + **Resetar conta** with validation, overwrite confirmation, and success/error feedback.
  - Add discreet **Ver tutorial rápido** button.
- Update `src/components/layout/TopNav.tsx`: remove `"Carregar demonstração"` from profile dropdown and include `!isTutorialOpen` in smart hide-on-scroll.

## Phase 4: T2 Review & Verification
- Run adversarial T2 review via `security-reviewer` (blocking modal bypasses, JSON import XSS/prototype-pollution/size safety, modal sequencing, auth signOut escape hatch).
- Run `/verify-before-done` (`npx tsc --noEmit`, `npm run lint`, `npm run build`).
