# Spec: Goals Module Evolution (Custom Categories, Quick Deadlines, Countdown & Inline Milestones)

Date: 2026-12-28
Status: Approved for implementation

## 1. Objective

Evolve the Creative Life Goals module (`src/components/modules/GoalsModule.tsx` and supporting storage/UI files) to support user-managed life-area categories, quick deadline horizons with filtering and sorting, dynamic countdown badges with elapsed-time indicators, and inline expandable milestone checklists on goal cards, while preserving 100% backward compatibility with existing Supabase `user_workspace` records and Obsidian Dark + Neon Lime aesthetics (Dark & Light mode).

## 2. Data Model & Backward Compatibility

### 2.1 Types (`src/lib/storage/types.ts`)
- `GoalCategoryColor`: `"purple" | "lime" | "emerald" | "sky" | "amber" | "rose"` (6 subtle theme-compatible colors with `GOAL_CATEGORY_COLOR_CLASSES` supporting Dark and Light modes).
- `GoalCategoryItem`: `{ id: string; name: string; color: GoalCategoryColor; isDefault?: boolean }`.
- `DEFAULT_GOAL_CATEGORIES`: preserves the 5 original default areas (`saude` / `Saúde`, `estudos` / `Estudos / Carreira`, `financeiro` / `Financeiro`, `pessoal` / `Pessoal`, `criador` / `Criador / Projetos`), each with `isDefault: true`.
- `GoalArea`: widened to `string` (still compatible with the 5 default keys and custom category IDs).
- `GoalHorizon`: `"3m" | "6m" | "annual" | "custom"`.
- `Goal2027`: retains `targetDate?: string` for zero-breakage compatibility with existing Supabase workspaces and adds `horizon?: GoalHorizon`.
- `AppState`: adds `goalCategories: GoalCategoryItem[]` (persisted in `user_workspace.state`).

### 2.2 Migration (`src/lib/storage/local-storage-repo.ts` & `seed.ts`)
- `migrateState`:
  - Guarantees the 5 default `DEFAULT_GOAL_CATEGORIES` are always present plus any valid custom categories saved by the user.
  - Preserves existing `goals` cleanly: validates `horizon` if present (leaving legacy goals without `horizon` valid) and maps any orphaned unknown `area` to `"pessoal"` safely.
- `createEmptyState` and `createDemoState` initialize `goalCategories` with `DEFAULT_GOAL_CATEGORIES`.

### 2.3 Context Actions (`src/context/CreativeLifeContext.tsx`)
- `addGoalCategory(name: string, color: GoalCategoryColor): GoalCategoryItem | null`
- `updateGoalCategory(id: string, patch: { name?: string; color?: GoalCategoryColor }): void` (custom categories only)
- `deleteGoalCategory(id: string): void` (custom categories only; reassigns every goal with `area === id` to `"pessoal"` without deleting any goal)

## 3. UI & Functional Requirements

### 3.1 Custom Categories & Dynamic Radar
- Category filter pills show `Todas`, all active `goalCategories` (with subtle color dot), and a compact `+ Categoria` button at the end opening a clean category manager modal/popover to create (name + 6 subtle color options), rename, or delete custom categories (showing that deleting moves linked goals to `Pessoal`).
- Inside the Create/Edit Goal modal (`Área da vida`), users can also create a new custom category inline (name + 6 colors) and select it immediately.
- `LifeAreasRadarChart` dynamically renders N axes matching active `goalCategories` (adapting labels cleanly without clipping), and the hero summary dynamically reads `"Progresso médio das ${count} áreas da vida"`.
- `OverviewModule.tsx` resolves goal category names and badge colors from `state.goalCategories` (fallback to `Pessoal` / `GOAL_AREA_LABELS`).

### 3.2 Quick Deadlines, Horizon Filter & Sorting
- Modal titles use `"Nova meta"` / `"Editar meta"` (no fixed `"2027"` year).
- Quick deadline shortcut buttons above/beside `"Prazo desejado"`:
  - **3 meses** (`horizon: "3m"`, `today + 90 days`)
  - **6 meses** (`horizon: "6m"`, `today + 180 days`)
  - **Anual** (`horizon: "annual"`, Dec 31 of current year if >= 30 days away, otherwise `today + 365 days`)
  - **Personalizado** (`horizon: "custom"`, free date picker; manually editing date sets `horizon: "custom"`).
- Main Goals page includes a discreet secondary filter bar:
  - Horizon pills: `Todos` | `3 meses` | `6 meses` | `Anual` (infers legacy goals without `horizon` gracefully from their deadline span so older goals remain discoverable).
  - Sort select (`GlassSelect` size `sm`): `Mais urgentes`, `Menor progresso`, `Recentes`.

### 3.3 Dynamic Countdown & Running Time
- Each goal card shows a dynamic countdown badge calculated from `todayKey`:
  - Completed (`progress >= 100`): `Concluída` (neon-lime)
  - Overdue (`daysRemaining < 0`): `Atrasada há X dia(s)` (subtle red)
  - Due today (`daysRemaining === 0`): `Vence hoje` (amber/red)
  - 1 to 15 days left: `Faltam X dia(s)` (subtle amber, exact date in tooltip/caption)
  - > 15 days left: `Faltam X dias` (neutral/discreet, exact date in tooltip/caption)
- When both `createdAt` and `targetDate` exist (and not completed), display a subtle, clean running-time indicator showing remaining days out of total deadline span plus target date.

### 3.4 Inline Expandable Milestones & Responsiveness
- Cards with milestones display a clickable summary button (e.g., `0/2 marcos`) that expands/collapses the milestone checkboxes inline directly inside the card without opening a modal.
- Toggling an inline checkbox calls `toggleGoalMilestone` and automatically recalculates `goal.progress`.
- Keep a compact action inside the expanded panel to open the full Milestones modal for adding/deleting milestones.
- Goals without milestones keep the manual range slider, click-to-edit exact percentage, and quick `"Concluir"` button.
- Responsive on mobile and desktop with zero horizontal overflow (`overflow-x-hidden` / `min-w-0` / flex-wrap).

## 4. Verification
- Backward compatibility verified for legacy Supabase goals (missing `goalCategories` or `horizon`).
- `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass with exit code 0.
