# Creative Life: Product & Technical Specification

Date: 2026-12-21
Status: Approved (derived from user brief)
Stack: Next.js 16.5.3 (App Router, `cacheComponents: true`), React 19.3, TypeScript 5, Tailwind CSS 4, Framer Motion 15, Lucide React 1.94.

## 1. Vision & Scope

**Creative Life** is a personal operating system web application (part of the "Creative" product family) for daily organization, weekly planning, habit tracking, 2027 goals, reading and notes, and optional Instagram content creation workflow. Designed for multi-user adoption, local-first today with a decoupled repository interface ready to swap `localStorage` for Supabase Auth + Postgres in a future phase without refactoring UI components.

### In Scope
1. **Obsidian Glass + Neon Lime Visual Identity**
   - Global background: `#050507` deep obsidian with subtle architectural grid/mesh overlay and layered ambient glows (`#B8FF00` lime + dark emerald/graphite accents at edges without hurting text legibility).
   - Primary accent: `#B8FF00` / `#A3E635` for active navigation pills, progress fills, primary CTAs, streak highlights, and heatmap intensities. Text on lime buttons/pills MUST be dark (`#09090B`) for WCAG AAA contrast (> 13:1).
   - Glassmorphism surfaces: translucent cards (`bg-white/[0.03]` or `bg-[#0C0D12]/70` with `backdrop-blur-xl`), crisp border (`border-white/[0.08]`), subtle specular top rim light (`inset` top highlight), and cursor-tracking radial spotlight hover effect (`GlassCard` component).
   - Typography: `Plus Jakarta Sans` (headings, KPIs, navigation) and `Inter` (UI body, data, `tabular-nums` for all numbers/timers/counters). No excessive ALL CAPS.
   - Motion (`framer-motion`): `MotionConfig reducedMotion="user"` globally; fluid module transitions; shared `layoutId` sliding pill in top navigation and sub-tabs; spring progress animations for water, habits, goals, and task completions.

2. **Navigation: Zero Sidebar**
   - Strictly forbidden: any sidebar navigation.
   - Desktop/Tablet: fixed floating glass pill Top Nav (`header`) centered at top:
     - Left: geometric neon-lime **Creative Life** emblem + brand name.
     - Center: active module pills only (`Início`, `Semana`, `Hábitos`, `Metas 2027`, `Leituras & Notas`, plus `Conteúdo` only when enabled).
     - Right: quick streak counter (flame icon + consecutive days), module customization / settings trigger, and user profile menu (switch profile / settings / demo data / reset).
   - Mobile (< 768px): compact floating top bar (logo + streak + profile/settings) + clean floating bottom dock for single-hand PWA ergonomics.

3. **Multi-User Experience & 3-Step Onboarding**
   - First-access 3-step onboarding modal/flow (re-editable anytime in Settings):
     1. User name + daily water target (preset chips e.g. 2.0L, 2.5L, 3.0L, 3.5L + custom ml input).
     2. Active modules selection (toggle `Conteúdo / Instagram` on/off; optional toggles for secondary modules while keeping `Início` always active).
     3. Initial daily habits customization: preloaded defaults (`Suplementação`, `Água`, `Treino`, `Estudos`, `Leitura`), with ability to add custom habits or remove defaults, choosing simple (boolean) or quantitative (target + unit) type.
   - Data architecture (`src/lib/storage/`):
     - `types.ts`: full domain types (`UserProfile`, `ModuleId`, `TaskItem`, `RoutineBlock`, `HabitDefinition`, `HabitLogMap`, `Goal2027`, `GoalMilestone`, `BookItem`, `BookQuote`, `NoteItem`, `NoteChecklistItem`, `ContentItem`, `AppState`).
     - `repository.ts`: async `CreativeLifeRepository` interface (`loadState`, `saveState`, `resetState`, `loadDemoState`, `exportJson`, `importJson`) ready for a drop-in `SupabaseRepository` implementation later.
     - `local-storage-repo.ts`: concrete `LocalStorageRepository` implementation with schema versioning, safe JSON parsing, SSR guards, and multi-profile namespace support.
     - `demo-data.ts`: rich, realistic PT-BR seed data (including 16 weeks of realistic habit history for the heatmap, tasks for today and the week, routine blocks, 2027 goals across all 5 life areas, active/finished books with quotes, notes with checklists, and Instagram pipeline cards).
   - Settings modal/drawer: edit profile name, water goal, active modules, habits, plus discreet buttons for "Carregar dados de demonstração" and "Resetar conta".

4. **Six Mandatory Modules**
   - **M1: Início (Painel Geral)**
     - Dynamic greeting by local hour (`Bom dia`, `Boa tarde`, `Boa noite`, + user name), formatted PT-BR current date, streak badge pill.
     - 4 glass KPI cards: Tarefas de hoje (`X/Y`), Água hoje (`X.XL / Y.YL` with quick `+250ml` and `+500ml` buttons + animated progress bar), Metas 2027 (`% geral`), Hábitos de hoje (`X/Y`).
     - Interactive summary blocks below: Tarefas de hoje (direct check-off + link to Semana), Hábitos da semana (quick clickable weekly grid), Metas de 2027 em destaque (top goals with progress bars).
   - **M2: Semana (Organizador Semanal + Hoje)**
     - Clean segmented switch (`layoutId`) between **Hoje** and **Semana**.
     - **Hoje**: quick-add input (Enter to submit with optional time + category tag), task list with time badge, category tag, checkbox toggle, delete, and a circular SVG progress ring showing day completion %.
     - **Semana**: 7-day columns (`Seg` to `Dom`) showing scheduled tasks with check-off and quick add, a "Puxar pendentes para amanhã" action button to roll over incomplete tasks from past/current day to the next day, plus a structured **Grade de rotina por horário** (hourly routine timeline blocks editable/checkable).
   - **M3: Hábitos**
     - Interactive daily check-in supporting simple boolean habits (`Suplementação`, `Treino`, `Estudos`, `Leitura`, custom) and quantitative habits (`Água` in ml/L with `+250ml` / `+500ml` / custom increment controls and progress bar).
     - Clickable weekly grid (`Seg` to `Dom`) with instant tactile/visual feedback.
     - **Mapa de Consistência (GitHub-style Heatmap)**: last 16 weeks (112 days) rendered in neon-lime intensity tiers based on daily completion %, with date + % tooltips on hover/focus, plus stats cards for Current Streak (`Sequência atual`), Best Streak (`Melhor sequência`), and 16-week average.
     - Add/remove/edit habit modal.
   - **M4: Metas 2027**
     - Hero summary card: circular SVG overall year progress ring + active goals count + completed milestones count.
     - Area filter pills and organized groups by life area: `Saúde`, `Estudos/Carreira`, `Financeiro`, `Pessoal`, `Criador/Projetos`.
     - Goal cards with animated progress bar, quick progress increment/decrement controls (or slider/auto-calc from milestones), and clickable milestones/sub-goals list.
     - Glass modal to create, edit, and delete goals (including managing milestones).
   - **M5: Leituras & Notas (2 clean sub-tabs)**
     - **Leituras**: Annual books goal card (progress bar + editable yearly target), bookshelf split into "Lendo agora" (pages progress bar + quick `+10p` / `+25p` / exact page update + mark as finished) and "Já li" (rating/completion date), **Calculadora de Ritmo** (interactive calculator for current book or custom inputs: predicts finish date from current pages/day pace, and computes pages/day needed to hit a target date), plus "Citações favoritas" section (add/delete quotes linked to books), and modal to add/edit books.
     - **Notas**: 2-column layout (responsive stacked/toggle on mobile): left column with search input, tag filter chips, and note list; right column with clean editor supporting title, tags, rich formatting shortcuts (bold/italic/heading/bullet/quote markdown-lite toolbar + preview toggle), and interactive checklists (add/toggle/remove checklist items).
   - **M6: Conteúdo (Creator / Instagram, toggleable module)**
     - Clean switch between **Pipeline (Kanban)** (`Ideia` -> `Roteiro` -> `Produção` -> `Agendado` -> `Postado`) with quick stage movement controls (move left/right or select stage, mobile-friendly) and **Cronograma** (date-sorted calendar/list timeline view).
     - Full item editor modal: title, format (`Reels`, `Carrossel`, `Stories`, `Post`), pillar/theme, scheduled date, hook (`Gancho`), script/caption (`Roteiro / Legenda`), and interactive production checklist (`Checklist de produção`).

5. **PWA & Validation**
   - `src/app/manifest.ts` + clean SVG/PNG PWA icons in `public/icons/` (`icon-192.svg`, `icon-512.svg`, `apple-touch-icon.svg` or PNGs) + proper `viewport` (`themeColor: '#050507'`).
   - Full responsive layout (375px mobile through 1440px+ desktop, zero horizontal overflow).
   - Clean `npx tsc --noEmit`, `npm run lint`, `npm run build` with Next.js 16 `cacheComponents: true` intact and Vercel deploy ready.

### Out of Scope
- Real Supabase backend connection / network authentication (deferred to Phase 2; only repository abstraction is implemented now).
- External API integrations (Instagram Graph API, Google Books API).

## 2. Resolved Design Decisions (Phase 2 Clarify)

1. **Hydration & Next.js 16 `cacheComponents` safety**: All client time (`new Date()`) and `localStorage` reads occur inside client components after mount (with an obsidian loading skeleton during initial micro-hydration), preventing SSR/CSR mismatch and complying with `cacheComponents: true`.
2. **Client-side module switching vs multi-route**: Single unified SPA shell at `/` with URL hash/query sync (optional) and Framer Motion `AnimatePresence` transitions so switching tabs feels instantaneous, preserves scroll/state smoothly, and works offline cleanly as a PWA.
3. **Water habit synchronization**: Water logged on the **Início** KPI card (`+250ml` / `+500ml`) writes to the same daily habit log entry as the quantitative `Água` habit in the **Hábitos** module, keeping all metrics 100% in sync.
4. **Contrast & accessibility**: Primary text `#F4F4F5` (zinc-100), secondary text `#A1A1AA` (zinc-400), muted labels `#71717A` (zinc-500) only for large/decorative elements (use `#A1A1AA` for readable small labels to stay >= 4.5:1 on `#0C0D12`). Dark text `#09090B` on all `#B8FF00` / `#A3E635` fills. Visible keyboard focus rings (`focus-visible:ring-2 focus-visible:ring-[#B8FF00]/70`).

## 3. Acceptance Criteria

- [ ] Zero sidebar anywhere in desktop or mobile layouts.
- [ ] Floating glass Top Nav pill with `layoutId` active indicator, logo, active module pills only, streak badge, settings button, profile menu.
- [ ] Mobile compact top bar + bottom floating dock, zero horizontal overflow at 375px.
- [ ] 3-step onboarding on first access, editable later in Settings; includes "Carregar dados de demonstração" and "Resetar conta".
- [ ] Decoupled typed repository in `src/lib/storage/` ready for Supabase swap.
- [ ] All 6 modules fully interactive and persisted to storage.
- [ ] `prefers-reduced-motion` honored via Framer Motion `MotionConfig` and CSS media query.
- [ ] PWA `manifest.ts` + icons + viewport theme color present.
- [ ] `critic` agent audit passes on contrast, responsiveness, and visual cohesion.
- [ ] `npx tsc --noEmit`, `npm run lint`, and `npm run build` all pass with exit code 0.


---

## 4. V2 Visual & Functional Upgrade Spec (2026-12-21)

### 4.1 Atmospheric Background, Secondary Purple Palette & Dark/Light Mode
- **Theme Mode**: Full Dark Mode (default) and Light Mode persisted in `localStorage` (`creative-life:theme`) with a discreet Sun/Moon toggle in `TopNav`. All surfaces, text, borders, inputs, modals, and accents use semantic CSS variables (`[data-theme="dark"]` / `[data-theme="light"]`) guaranteeing WCAG AA+ contrast in both modes.
- **Official Palette**:
  - Primary Accent: Neon Lime (`#B8FF00` / `#A3E635`; `#09090B` dark text on lime fills; legible deep lime `#4D7C0F` / `#3F6212` for lime text/icons in Light Mode).
  - Secondary Accent: Deep / Vibrant Purple (`#2E1065`, `#4C1D95`, `#7C3AED` in Dark; `#5B21B6`, `#7C3AED` in Light).
- **Global Background (Zero Grid)**:
  - Dark Mode: `#050507` base + subtle dot-matrix + translucent vertical light beams (fluted glass columns) + fine grain/noise texture + layered purple (`#4C1D95`/`#7C3AED`) and neon-lime (`#B8FF00`) edge ambient lighting (Sui-inspired atmosphere without reducing text readability).
  - Light Mode: `#F6F7FB` / `#FFFFFF` base + discreet dot-matrix + soft lavender/ice-gray vertical light beams + crisp translucent light glass surfaces + dark high-contrast slate typography.
- **No Cursor Spotlight**: Remove pointer-tracking radial spotlight hover from `GlassCard`.
- **Refined Controls**: Replace thick green focus rings with subtle `ring-1` focus outlines; replace all native `<select>` controls with a custom themed `GlassSelect` dropdown component.

### 4.2 Top Navigation Refinements
- True glassmorphism (`backdrop-blur-2xl`, translucent glass background, specular border).
- Remove the inner bordered container around navigation pills (no rectangle inside rectangle).
- Rename "Semana" to **"Agenda"** across TopNav, MobileDock, Onboarding, Settings, Overview, and module headings.
- Fix Profile menu dropdown (`CR`/`MA`) so it renders strictly `position: absolute` outside the TopNav flex flow, never stretching header height when open.

### 4.3 Onboarding Redesign
- Elevated premium SaaS first-access hero/wizard over the new dot-matrix + vertical light beams canvas with subtle purple + neon-lime glass accents.
- Step 2: rename "Semana" to **"Agenda"** and "Conteúdo para Instagram" to **"Conteúdo para Redes Sociais"**; remove the lone clapperboard icon on the Content card so all 6 module cards share identical visual layout.

### 4.4 Agenda Module (Hoje | Semana | Mês + Trello Modal + Editable Tags)
- Views: **`Hoje` | `Semana` | `Mês`** (interactive monthly calendar showing scheduled and recurring tasks per day).
- **Hoje Side Panel Sync**: tasks added in *Foco de Hoje* (especially with time, or scheduled for today) appear and are counted in the adjacent *Blocos de rotina hoje* panel so it stays synchronized instead of showing `0/0`.
- **Trello-style Task Modal + Recurrence**: clicking any task opens a full glass modal for title, detailed description, editable tags/categories, internal checklist with progress bar, start date, due date/time, and recurrence (`Nunca`, `Diariamente`, `Segunda a sexta`, `Semanal` with `D S T Q Q S S` weekday selector, `Mensalmente`).
- **Editable Categories / Tags**: add, rename, recolor, and delete task categories (`Foco`, `Saúde`, `Estudos`, `Criador`, `Pessoal`) directly inside Agenda.

### 4.5 Hábitos & Metas 2027 Refinements
- **Hábitos**: remove the locked giant Water card pinned at the top; integrate Water cleanly in the same unified card layout as all other habits so it can be edited, hidden, or deleted like any habit.
- **Metas 2027**: when a goal has zero milestones, hide the `Marcos (0/0)` section and `+ Novo marco` inline field from the card (milestones can be added anytime via Edit Goal modal).

### 4.6 Conteúdo (Estúdio do Criador / Redes Sociais)
- Rename from "Conteúdo para Instagram" to **"Conteúdo para Redes Sociais"** / **"Estúdio do Criador"**.
- Add Social Platform selector with recognizable custom SVG brand logos for **Instagram**, **TikTok**, **YouTube**, **LinkedIn**, **X (Twitter)**, and **Threads** shown on Kanban cards, Cronograma items, and modal.
- Expand content formats to 10 options: `Reels`, `Shorts`, `TikTok`, `Vídeo Longo`, `Carrossel`, `Stories`, `Post Único`, `Thread`, `Artigo / Newsletter`, `Live`.
