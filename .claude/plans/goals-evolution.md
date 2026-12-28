# Implementation Plan: Goals Module Evolution

Spec: `docs/specs/2026-12-28-goals-evolution/spec.md`

## Phase 1: Storage Types, Defaults & Migration
- Update `src/lib/storage/types.ts`: add `GoalCategoryColor`, `GoalCategoryItem`, `GoalHorizon`, `DEFAULT_GOAL_CATEGORIES`, `GOAL_CATEGORY_COLOR_CLASSES`, widen `GoalArea = string`, add `horizon?: GoalHorizon` to `Goal2027`, add `goalCategories: GoalCategoryItem[]` to `AppState`.
- Update `src/lib/storage/seed.ts` and `src/lib/storage/local-storage-repo.ts`: seed `DEFAULT_GOAL_CATEGORIES` and preserve/migrate `goalCategories` and `goal.horizon` with full backward compatibility.

## Phase 2: Context CRUD Actions
- Update `src/context/CreativeLifeContext.tsx`: implement `addGoalCategory`, `updateGoalCategory`, and `deleteGoalCategory` (reassigning goals to `"pessoal"` on delete without deleting goals).

## Phase 3: Dynamic Radar, Overview & Goals UI
- Update `src/components/ui/LifeAreasRadarChart.tsx`: support dynamic N categories, custom labels/colors, clean label truncation without SVG clipping.
- Update `src/components/modules/OverviewModule.tsx`: resolve goal category name and color dynamically from `state.goalCategories`.
- Evolve `src/components/modules/GoalsModule.tsx`:
  - Category filter bar with `+ Categoria` button + clean Category Manager modal (create/rename/delete custom categories with 6 dark-friendly colors).
  - Inline "+ Nova área" creation inside Create/Edit Goal modal.
  - Quick deadline horizon buttons (`3 meses`, `6 meses`, `Anual`, `Personalizado`) and titles `"Nova meta"` / `"Editar meta"`.
  - Discreet horizon filter (`Todos` | `3 meses` | `6 meses` | `Anual`) and sort select (`Mais urgentes`, `Menor progresso`, `Recentes`).
  - Dynamic countdown badge (`Faltam X dias`, `Vence hoje`, `Atrasada há X dias`, `Concluída`) + subtle running-time indicator.
  - Inline expandable milestone checkboxes right on the card with auto-recalculated progress, preserving manual slider for goals without milestones.

## Phase 4: T2 Critic Audit & Verification
- Run adversarial T2 review via `critic` (contrast Dark/Light, responsiveness, zero horizontal overflow, backward compatibility, state edge cases).
- Run `/verify-before-done` (`npx tsc --noEmit`, `npm run lint`, `npm run build`).
