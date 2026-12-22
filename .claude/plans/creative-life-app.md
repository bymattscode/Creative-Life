# Implementation Plan: Creative Life

Date: 2026-12-21
Spec: [docs/specs/2026-12-21-creative-life/spec.md](file:///d:/Usuario%20(Arquivos)/Documentos/Creative-Life/docs/specs/2026-12-21-creative-life/spec.md)
Status: Completed (all phases verified 2026-12-21)

## Goal
Design and build the complete **Creative Life** Next.js 16 personal operating system web application with Obsidian Glass + Neon Lime aesthetics, zero-sidebar floating navigation, 3-step multi-user onboarding, decoupled storage layer, all 6 interactive modules, PWA manifest, critic audit, and full build verification.

## Phases

### Phase 1: Design System, Fonts, PWA, Storage Layer & App Context
- **Owner**: `designer` agent
- **Files Touched**:
  - `src/app/layout.tsx` (Plus Jakarta Sans + Inter, Metadata, Viewport `#050507`, `lang="pt-BR"`)
  - `src/app/globals.css` (Obsidian `#050507` palette, grid/mesh ambient canvas, glassmorphism utilities, rim light, scrollbar, `tabular-nums`, reduced-motion CSS)
  - `src/app/manifest.ts` (PWA Web App Manifest)
  - `public/icons/icon-192.svg`, `public/icons/icon-512.svg` (crisp geometric Creative Life neon-lime icons)
  - `src/lib/storage/types.ts`
  - `src/lib/storage/repository.ts`
  - `src/lib/storage/demo-data.ts`
  - `src/lib/storage/local-storage-repo.ts`
  - `src/lib/storage/index.ts`
  - `src/lib/date-utils.ts` (hydration-safe PT-BR date formatting, week calculations, 16-week heatmap matrix, streak computation)
  - `src/context/CreativeLifeContext.tsx` (state provider consuming repository abstraction)
  - `src/components/ui/GlassCard.tsx` (cursor-tracking spotlight hover + rim light)
  - `src/components/ui/ProgressRing.tsx` (animated SVG circular progress ring)
  - `src/components/ui/GlassModal.tsx` (accessible Escape-closable glass dialog)
  - `src/components/ui/BrandLogo.tsx` (geometric neon-lime Creative Life mark)
- **Verify**: `npx tsc --noEmit`

### Phase 2: Navigation Shell, Onboarding, Settings & Module 1 (Início)
- **Owner**: `designer` agent
- **Files Touched**:
  - `src/components/layout/TopNav.tsx` (floating glass pill top nav with `layoutId` indicator, streak badge, settings trigger, profile dropdown)
  - `src/components/layout/MobileDock.tsx` (clean floating bottom dock for mobile)
  - `src/components/onboarding/OnboardingFlow.tsx` (3-step wizard: name & water goal, active modules, initial habits)
  - `src/components/settings/SettingsModal.tsx` (edit profile, water target, active modules, manage habits, load demo data, reset account)
  - `src/components/modules/OverviewModule.tsx` (greeting, date, streak pill, 4 glass KPIs with water quick buttons, interactive today tasks, weekly habit grid, featured 2027 goals)
  - `src/components/CreativeLifeApp.tsx` (root client shell with `MotionConfig reducedMotion="user"`, ambient background layers, tab transitions)
  - `src/app/page.tsx` (clean entry rendering `CreativeLifeApp`)
- **Verify**: `npx tsc --noEmit`

### Phase 3: Modules 2, 3 & 4 (Semana, Hábitos, Metas 2027)
- **Owner**: `designer` agent
- **Files Touched**:
  - `src/components/modules/WeekModule.tsx` (Hoje view with quick-add Enter + time/tags + progress ring; Semana view with Mon-Sun columns + rollover pending tasks to next day + hourly routine grid)
  - `src/components/modules/HabitsModule.tsx` (daily simple + quantitative water check-in, clickable Mon-Sun grid, 16-week GitHub-style neon-lime heatmap with tooltips & streak stats, add/remove habit modal)
  - `src/components/modules/GoalsModule.tsx` (overall 2027 progress ring hero, 5 life areas, goal cards with progress controls + clickable milestones, create/edit/delete glass modal)
- **Verify**: `npx tsc --noEmit`

### Phase 4: Modules 5 & 6 (Leituras & Notas, Conteúdo)
- **Owner**: `designer` agent
- **Files Touched**:
  - `src/components/modules/ReadingNotesModule.tsx` (2 sub-tabs with `layoutId`: Leituras with annual goal, Lendo agora / Já li shelves, Pace Calculator, Favorite Quotes; Notas with 2-col layout, search, tag filters, note list, clean editor with formatting toolbar and checklists)
  - `src/components/modules/ContentModule.tsx` (Pipeline Kanban 5 stages + Cronograma calendar/date list view; full editor modal with format, pillar, date, hook, script/caption, production checklist)
- **Verify**: `npx tsc --noEmit`

### Phase 5: Critic Audit & Remediation (T2 Gate)
- **Owner**: `critic` agent (read-only audit) -> `designer` agent (remediation)
- **Scope**: Adversarial audit of contrast (WCAG AA/AAA, dark text on neon lime, muted text contrast), responsiveness (375px mobile overflow, bottom dock clearance, Kanban/heatmap scrolling), visual cohesion (rim light, spotlight hover, zero sidebar, reduced motion), and spec completeness.
- **Verify**: Zero Critical/High findings unresolved; log T2 gate to `~/.claude/autonomy-gates.jsonl`.

### Phase 6: Final Verification (`/verify-before-done`)
- **Commands**:
  - `npx tsc --noEmit`
  - `npm run lint`
  - `npm run build`
- **Verify**: All three exit with code 0.

## Replanning Triggers
- Next.js 16 `cacheComponents` prerender conflict -> isolate client state behind clean client boundary.
- Tailwind v4 custom CSS syntax issue -> adjust `@theme inline` or standard CSS layers.


---

## V2 Upgrade Phases (Added 2026-12-21)

### Phase 7: Theme System (Dark/Light), Atmospheric Backdrop, Custom `GlassSelect` & TopNav Fixes
- **Owner**: `designer` agent
- **Files Touched**:
  - `src/app/layout.tsx` (inline dark/light theme bootstrap script, `suppressHydrationWarning`)
  - `src/app/globals.css` (full Dark & Light CSS variables, purple secondary tokens `#2E1065`/`#4C1D95`/`#7C3AED`, dot-matrix + vertical light beams + fine noise replacing `.obsidian-grid`, refined `ring-1` focus styles)
  - `src/context/ThemeContext.tsx` (dark/light state persisted in `localStorage`, default `"dark"`)
  - `src/components/ui/GlassCard.tsx` (remove mouse-tracking spotlight hover; dual-theme glass surfaces)
  - `src/components/ui/GlassSelect.tsx` (custom accessible themed dropdown replacing native `<select>`)
  - `src/components/ui/GlassModal.tsx`, `ProgressRing.tsx`, `BrandLogo.tsx` (dual-theme CSS tokens)
  - `src/components/layout/TopNav.tsx` (real glassmorphism, remove inner nav box/border, Sun/Moon toggle, rename `Semana` -> `Agenda`, fix `position: absolute` profile dropdown so bar never stretches)
  - `src/components/layout/MobileDock.tsx` (dual-theme + `Agenda` label)
  - `src/components/CreativeLifeApp.tsx` (new atmospheric dot-matrix + vertical light beams + noise canvas)

### Phase 8: Storage Schema V2, Onboarding Redesign, Settings, Overview, Agenda, Habits & Goals
- **Owner**: `designer` agent
- **Files Touched**:
  - `src/lib/storage/types.ts` (task description, checklist, startDate, dueDate/time, recurrence, editable `TaskCategoryDefinition[]`, habit `hidden`, `SocialPlatform`, 10 `ContentFormat`s, rename module labels)
  - `src/lib/storage/demo-data.ts` & `local-storage-repo.ts` (safe migration for existing localStorage data + updated demo seed)
  - `src/lib/date-utils.ts` (month calendar grid + recurrence expansion helpers)
  - `src/context/CreativeLifeContext.tsx` (task full update, category CRUD, habit hide/unhide & allow deleting/editing Water, updated content fields)
  - `src/components/onboarding/OnboardingFlow.tsx` (premium SaaS hero/wizard redesign over new atmospheric backdrop, `Agenda` + `Conteúdo para Redes Sociais`, uniform 6 module cards without lone clapperboard icon)
  - `src/components/settings/SettingsModal.tsx` (dual-theme + hidden habits restore + `Agenda` / `Conteúdo para Redes Sociais` labels)
  - `src/components/modules/OverviewModule.tsx` (dual-theme, handle hidden/removed water habit gracefully, open Trello modal or navigate cleanly)
  - `src/components/modules/WeekModule.tsx` (Agenda: `Hoje | Semana | Mês`, synced Hoje side panel with scheduled tasks + routine blocks, Trello-style task edit modal with checklist & recurrence, editable tag/category manager)
  - `src/components/modules/HabitsModule.tsx` (unpinned Water habit unified with all habits; edit/hide/remove any habit)
  - `src/components/modules/GoalsModule.tsx` (hide `Marcos (0/0)` and inline `+ Novo marco` when a goal has no milestones; dual-theme polish)
  - `src/components/modules/ReadingNotesModule.tsx` (dual-theme + `GlassSelect` + `ring-1` inputs)

### Phase 9: Content Studio (Redes Sociais + Official SVG Platform Logos + 10 Formats)
- **Owner**: `designer` agent
- **Files Touched**:
  - `src/components/ui/SocialPlatformIcon.tsx` (clean SVG brand logos for Instagram, TikTok, YouTube, LinkedIn, X, Threads)
  - `src/components/modules/ContentModule.tsx` (Estúdio do Criador / Conteúdo para Redes Sociais, platform filter + selector with logos, 10 expanded formats, `GlassSelect`, dual-theme Kanban & Cronograma)

### Phase 10: Critic Audit (Dark & Light Contrast, Alignment, Responsiveness) & `/verify-before-done`
- **Owner**: `critic` (read-only) -> `designer` (fixes) -> `/verify-before-done`
- **Verify**: `npx tsc --noEmit`, `npm run lint`, `npm run build` (all exit 0).
