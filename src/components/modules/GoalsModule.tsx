"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Edit3,
  Plus,
  SlidersHorizontal,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import {
  GOAL_AREA_LABELS,
  GOAL_CATEGORY_COLOR_CLASSES,
  type Goal2027,
  type GoalArea,
  type GoalCategoryColor,
  type GoalCategoryItem,
  type GoalHorizon,
  type GoalMilestone,
} from "@/lib/storage";
import {
  addDays,
  formatShortPtBrDate,
  parseDateKey,
  toDateKey,
} from "@/lib/date-utils";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassModal } from "@/components/ui/GlassModal";
import { GlassSelect } from "@/components/ui/GlassSelect";
import {
  LifeAreasRadarChart,
  type RadarAreaDatum,
} from "@/components/ui/LifeAreasRadarChart";
import { ProgressRing } from "@/components/ui/ProgressRing";

const CATEGORY_COLOR_OPTIONS: GoalCategoryColor[] = [
  "lime",
  "emerald",
  "cyan",
  "sky",
  "indigo",
  "purple",
  "fuchsia",
  "rose",
  "red",
  "orange",
  "amber",
  "slate",
];

type AreaFilter = "all" | GoalArea;
type HorizonFilter = "all" | "3m" | "6m" | "annual";
type GoalSortMode = "urgent" | "lowest_progress" | "recent";

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;
const GOAL_EDITOR_FORM_ID = "goal-editor-form";

function diffDateKeys(fromKey: string, toKey: string): number {
  const fromMs = parseDateKey(fromKey).getTime();
  const toMs = parseDateKey(toKey).getTime();
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

function extractCreatedDateKey(createdAt: string | undefined): string | null {
  if (!createdAt) return null;
  if (DATE_KEY_RE.test(createdAt.trim())) return createdAt.trim();
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return null;
  return toDateKey(parsed);
}

function formatTargetDateLabel(targetDate: string, todayKey: string): string {
  if (!DATE_KEY_RE.test(targetDate)) return targetDate;
  const base = formatShortPtBrDate(targetDate);
  const currentYear = parseDateKey(todayKey).getFullYear();
  const targetYear = parseDateKey(targetDate).getFullYear();
  return targetYear !== currentYear ? `${base} ${targetYear}` : base;
}

function computeAnnualShortcutDate(todayKey: string): string {
  const currentYear = parseDateKey(todayKey).getFullYear();
  const endOfYearKey = `${currentYear}-12-31`;
  const remainingInYear = diffDateKeys(todayKey, endOfYearKey);
  return remainingInYear >= 30 ? endOfYearKey : addDays(todayKey, 365);
}

function inferGoalHorizon(goal: Goal2027, todayKey: string): GoalHorizon {
  if (goal.horizon) return goal.horizon;
  if (!goal.targetDate || !DATE_KEY_RE.test(goal.targetDate)) return "custom";

  const createdKey = extractCreatedDateKey(goal.createdAt) ?? todayKey;
  const totalSpan = diffDateKeys(createdKey, goal.targetDate);
  const effectiveSpan =
    totalSpan > 0 ? totalSpan : diffDateKeys(todayKey, goal.targetDate);

  if (effectiveSpan <= 115) return "3m";
  if (effectiveSpan <= 220) return "6m";
  if (effectiveSpan <= 420) return "annual";
  return "custom";
}

function toShortRadarLabel(name: string): string {
  const primary = name.split("/")[0]?.trim() || name.trim();
  if (primary.length <= 12) return primary;
  return `${primary.slice(0, 11).trim()}…`;
}

interface CountdownBadgeInfo {
  label: string;
  tone: "done" | "overdue" | "today" | "soon" | "normal";
  tooltip: string;
}

function getCountdownInfo(
  goal: Goal2027,
  todayKey: string
): CountdownBadgeInfo | null {
  if (goal.progress >= 100) {
    return {
      label: "Concluída",
      tone: "done",
      tooltip: goal.targetDate
        ? `Meta concluída (prazo ${formatTargetDateLabel(goal.targetDate, todayKey)})`
        : "Meta concluída",
    };
  }

  if (!goal.targetDate || !DATE_KEY_RE.test(goal.targetDate)) {
    return null;
  }

  const daysRemaining = diffDateKeys(todayKey, goal.targetDate);
  const formattedTarget = formatTargetDateLabel(goal.targetDate, todayKey);

  if (daysRemaining < 0) {
    const overdue = Math.abs(daysRemaining);
    return {
      label: `Atrasada há ${overdue} ${overdue === 1 ? "dia" : "dias"}`,
      tone: "overdue",
      tooltip: `Prazo original: ${formattedTarget}`,
    };
  }

  if (daysRemaining === 0) {
    return {
      label: "Vence hoje",
      tone: "today",
      tooltip: `Prazo: ${formattedTarget}`,
    };
  }

  if (daysRemaining <= 15) {
    return {
      label: `${daysRemaining === 1 ? "Falta" : "Faltam"} ${daysRemaining} ${daysRemaining === 1 ? "dia" : "dias"}`,
      tone: "soon",
      tooltip: `Prazo: ${formattedTarget}`,
    };
  }

  return {
    label: `Faltam ${daysRemaining} dias`,
    tone: "normal",
    tooltip: `Prazo: ${formattedTarget}`,
  };
}

const COUNTDOWN_TONE_CLASSES: Record<CountdownBadgeInfo["tone"], string> = {
  done: "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]",
  overdue: "border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300",
  today:
    "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300",
  soon: "border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300",
  normal:
    "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]",
};

interface GoalFormContentProps {
  formId: string;
  editingGoal: Goal2027 | null;
  todayKey: string;
  goalCategories: GoalCategoryItem[];
  onAddCategory: (
    name: string,
    color: GoalCategoryColor
  ) => GoalCategoryItem | null;
  onClose: () => void;
  onSave: (
    payload: Omit<Goal2027, "id" | "createdAt">,
    editingId?: string
  ) => void;
}

function GoalFormContent({
  formId,
  editingGoal,
  todayKey,
  goalCategories,
  onAddCategory,
  onClose,
  onSave,
}: GoalFormContentProps) {
  const defaultArea = goalCategories[0]?.id ?? "pessoal";
  const initialHorizon: GoalHorizon = editingGoal
    ? editingGoal.horizon ?? inferGoalHorizon(editingGoal, todayKey)
    : "annual";
  const initialDate = editingGoal
    ? editingGoal.targetDate ?? ""
    : computeAnnualShortcutDate(todayKey);

  const [title, setTitle] = useState(editingGoal?.title ?? "");
  const [description, setDescription] = useState(
    editingGoal?.description ?? ""
  );
  const [area, setArea] = useState<GoalArea>(
    editingGoal && goalCategories.some((c) => c.id === editingGoal.area)
      ? editingGoal.area
      : defaultArea
  );
  const [progress, setProgress] = useState(editingGoal?.progress ?? 0);
  const [horizon, setHorizon] = useState<GoalHorizon>(initialHorizon);
  const [targetDate, setTargetDate] = useState(initialDate);
  const [milestones, setMilestones] = useState<GoalMilestone[]>(
    editingGoal?.milestones ?? []
  );
  const [milestoneDraft, setMilestoneDraft] = useState("");

  // Inline custom category creation
  const [creatingArea, setCreatingArea] = useState(false);
  const [newAreaName, setNewAreaName] = useState("");
  const [newAreaColor, setNewAreaColor] =
    useState<GoalCategoryColor>("purple");
  const [newAreaError, setNewAreaError] = useState<string | null>(null);

  const handleSelectHorizon = (nextHorizon: GoalHorizon) => {
    setHorizon(nextHorizon);
    if (nextHorizon === "3m") {
      setTargetDate(addDays(todayKey, 90));
    } else if (nextHorizon === "6m") {
      setTargetDate(addDays(todayKey, 180));
    } else if (nextHorizon === "annual") {
      setTargetDate(computeAnnualShortcutDate(todayKey));
    }
  };

  const handleConfirmInlineArea = () => {
    const clean = newAreaName.trim();
    if (!clean) {
      setNewAreaError("Digite um nome para a nova área.");
      return;
    }
    const created = onAddCategory(clean, newAreaColor);
    if (!created) {
      setNewAreaError("Já existe uma área com esse nome.");
      return;
    }
    setArea(created.id);
    setNewAreaName("");
    setNewAreaError(null);
    setCreatingArea(false);
  };

  const handleAddMilestone = () => {
    const clean = milestoneDraft.trim();
    if (!clean) return;
    setMilestones((prev) => [
      ...prev,
      {
        id: `ms-${Date.now().toString(36)}-${prev.length}`,
        title: clean,
        completed: false,
      },
    ]);
    setMilestoneDraft("");
  };

  const handleUpdateMilestoneTitle = (milestoneId: string, nextTitle: string) => {
    setMilestones((prev) =>
      prev.map((m) => (m.id === milestoneId ? { ...m, title: nextTitle } : m))
    );
  };

  const handleToggleMilestoneDraft = (milestoneId: string) => {
    setMilestones((prev) =>
      prev.map((m) =>
        m.id === milestoneId ? { ...m, completed: !m.completed } : m
      )
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const cleanedMilestones = milestones
      .map((m) => ({ ...m, title: m.title.trim() }))
      .filter((m) => m.title.length > 0);

    const computedProgress =
      cleanedMilestones.length > 0
        ? Math.round(
            (cleanedMilestones.filter((m) => m.completed).length /
              cleanedMilestones.length) *
              100
          )
        : progress;

    onSave(
      {
        title: cleanTitle,
        description: description.trim() || undefined,
        area,
        progress: computedProgress,
        targetDate: targetDate || undefined,
        horizon,
        milestones: cleanedMilestones,
      },
      editingGoal?.id
    );
    onClose();
  };

  const horizonShortcuts: { id: GoalHorizon; label: string }[] = [
    { id: "3m", label: "3 meses" },
    { id: "6m", label: "6 meses" },
    { id: "annual", label: "Anual" },
    { id: "custom", label: "Personalizado" },
  ];

  return (
    <form id={formId} onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="goal-title"
          className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Objetivo principal
        </label>
        <input
          id="goal-title"
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex.: Correr meia maratona abaixo de 1h55"
          className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm"
        />
      </div>

      {/* Area selector + inline new category creator */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="goal-area"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Área da vida
          </label>
          <button
            type="button"
            onClick={() => {
              setCreatingArea((prev) => !prev);
              setNewAreaError(null);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-lime-text)] hover:border-[var(--accent-lime-border)] transition-colors cursor-pointer"
          >
            {creatingArea ? (
              <>
                <X className="h-3 w-3" />
                <span>Fechar</span>
              </>
            ) : (
              <>
                <Plus className="h-3 w-3" />
                <span>Nova área</span>
              </>
            )}
          </button>
        </div>

        <GlassSelect
          id="goal-area"
          value={area}
          onChange={(val) => setArea(val)}
          ariaLabel="Área da vida"
          options={goalCategories.map((c) => ({
            value: c.id,
            label: c.name,
            swatchClass: GOAL_CATEGORY_COLOR_CLASSES[c.color].dot,
          }))}
        />

        {creatingArea && (
          <div className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-3 space-y-2.5 overflow-x-hidden">
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={40}
                value={newAreaName}
                onChange={(e) => {
                  setNewAreaName(e.target.value);
                  setNewAreaError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleConfirmInlineArea();
                  }
                }}
                placeholder="Ex.: Espiritualidade, Viagens..."
                aria-label="Nome da nova área da vida"
                className="cl-input flex-1 min-w-0 rounded-xl px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleConfirmInlineArea}
                className="rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-3.5 py-1.5 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors shrink-0 cursor-pointer"
              >
                Criar
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--text-secondary)] mr-0.5">
                Cor:
              </span>
              {CATEGORY_COLOR_OPTIONS.map((colorKey) => {
                const style = GOAL_CATEGORY_COLOR_CLASSES[colorKey];
                const selected = newAreaColor === colorKey;
                return (
                  <button
                    key={colorKey}
                    type="button"
                    title={style.label}
                    aria-label={`Selecionar cor ${style.label}`}
                    onClick={() => setNewAreaColor(colorKey)}
                    className={`flex h-6 w-6 items-center justify-center rounded-full border transition-transform cursor-pointer ${
                      selected
                        ? "border-[var(--text-primary)] scale-110"
                        : "border-transparent opacity-70 hover:opacity-100"
                    }`}
                  >
                    <span className={`h-3.5 w-3.5 rounded-full ${style.dot}`} />
                  </button>
                );
              })}
            </div>

            {newAreaError && (
              <p className="text-[11px] text-red-600 dark:text-red-400">
                {newAreaError}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Quick Deadline Shortcuts + Custom Date Picker */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="goal-date"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Prazo desejado
          </label>
          {targetDate && (
            <button
              type="button"
              onClick={() => {
                setTargetDate("");
                setHorizon("custom");
              }}
              className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Sem prazo
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {horizonShortcuts.map((shortcut) => {
            const active = horizon === shortcut.id;
            return (
              <button
                key={shortcut.id}
                type="button"
                onClick={() => handleSelectHorizon(shortcut.id)}
                className={`rounded-full border px-3 py-1.5 font-display text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                    : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                }`}
              >
                {shortcut.label}
              </button>
            );
          })}
        </div>

        <input
          id="goal-date"
          type="date"
          value={targetDate}
          onChange={(e) => {
            setTargetDate(e.target.value);
            setHorizon("custom");
          }}
          className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm tabular-nums"
        />
      </div>

      <div>
        <label
          htmlFor="goal-desc"
          className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Contexto ou estratégia (opcional)
        </label>
        <textarea
          id="goal-desc"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Como você vai construir esse resultado na prática?"
          className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm resize-none"
        />
      </div>

      {milestones.length === 0 && (
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label
              htmlFor="goal-progress"
              className="font-medium text-[var(--text-secondary)]"
            >
              Progresso atual
            </label>
            <span className="font-display font-bold text-[var(--accent-lime-text)] tabular-nums">
              {progress}%
            </span>
          </div>
          <input
            id="goal-progress"
            type="range"
            min={0}
            max={100}
            step={1}
            value={progress}
            onChange={(e) => setProgress(Number(e.target.value))}
            style={
              {
                "--range-pct": `${progress}%`,
              } as React.CSSProperties
            }
            className="cl-range"
          />
        </div>
      )}

      {/* Milestones Editor (inline editable text + completion indicator + delete) */}
      <div className="space-y-2.5 pt-2 border-t border-[var(--border-glass)]">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-xs font-medium text-[var(--text-primary)]">
            Marcos e submetas (opcional)
          </label>
          {milestones.length > 0 && (
            <span className="text-[11px] text-[var(--text-secondary)]">
              Clique no texto para editar
            </span>
          )}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={milestoneDraft}
            onChange={(e) => setMilestoneDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddMilestone();
              }
            }}
            placeholder="Adicionar marco prático..."
            className="cl-input flex-1 min-w-0 rounded-xl px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={handleAddMilestone}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface-hover)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            Adicionar
          </button>
        </div>

        {milestones.length > 0 && (
          <div className="space-y-1.5">
            {milestones.map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 py-1.5 focus-within:border-[var(--accent-lime-border)] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => handleToggleMilestoneDraft(m.id)}
                  aria-label={
                    m.completed
                      ? `Desmarcar marco ${m.title}`
                      : `Marcar marco ${m.title} como concluído`
                  }
                  aria-pressed={m.completed}
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer ${
                    m.completed
                      ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                      : "border-[var(--border-strong)] hover:border-[var(--accent-lime-border)]"
                  }`}
                >
                  {m.completed && <Check className="h-3 w-3 stroke-[3]" />}
                </button>

                <input
                  type="text"
                  value={m.title}
                  onChange={(e) =>
                    handleUpdateMilestoneTitle(m.id, e.target.value)
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  aria-label="Editar texto do marco"
                  className={`flex-1 min-w-0 bg-transparent rounded-lg px-1.5 py-1 text-xs outline-none focus:bg-[var(--surface-glass)] transition-colors ${
                    m.completed
                      ? "line-through text-[var(--text-secondary)]"
                      : "text-[var(--text-primary)]"
                  }`}
                />

                <button
                  type="button"
                  onClick={() =>
                    setMilestones((prev) =>
                      prev.filter((item) => item.id !== m.id)
                    )
                  }
                  aria-label={`Remover marco ${m.title}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </form>
  );
}

function CategoryManagerContent({
  categories,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
}: {
  categories: GoalCategoryItem[];
  onAddCategory: (
    name: string,
    color: GoalCategoryColor
  ) => GoalCategoryItem | null;
  onUpdateCategory: (
    id: string,
    patch: { name?: string; color?: GoalCategoryColor }
  ) => void;
  onDeleteCategory: (id: string) => void;
}) {
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<GoalCategoryColor>("purple");
  const [createError, setCreateError] = useState<string | null>(null);

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) {
      setCreateError("Informe um nome para a categoria.");
      return;
    }
    const created = onAddCategory(clean, newColor);
    if (!created) {
      setCreateError("Já existe uma categoria com esse nome.");
      return;
    }
    setNewName("");
    setCreateError(null);
  };

  return (
    <div className="space-y-5 pb-2 overflow-x-hidden">
      {/* Editable list of ALL categories (matching Gerenciar etiquetas in WeekModule) */}
      <div className="space-y-2">
        {categories.map((cat) => (
          <div
            key={cat.id}
            className="flex flex-col gap-2 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] px-3 py-2.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <input
                type="text"
                maxLength={40}
                value={cat.name}
                onChange={(e) =>
                  onUpdateCategory(cat.id, { name: e.target.value })
                }
                onBlur={(e) => {
                  if (!e.target.value.trim()) {
                    onUpdateCategory(cat.id, {
                      name: GOAL_AREA_LABELS[cat.id] ?? "Categoria",
                    });
                  }
                }}
                aria-label={`Renomear categoria ${cat.name}`}
                className="cl-input flex-1 min-w-0 rounded-lg px-2.5 py-1.5 text-xs font-medium"
              />
              <button
                type="button"
                disabled={categories.length <= 1}
                onClick={() => onDeleteCategory(cat.id)}
                aria-label={`Excluir categoria ${cat.name}`}
                title={
                  categories.length <= 1
                    ? "Mantenha pelo menos uma categoria ativa"
                    : "Excluir categoria (metas vinculadas migram automaticamente)"
                }
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {CATEGORY_COLOR_OPTIONS.map((c) => {
                const active = cat.color === c;
                const style = GOAL_CATEGORY_COLOR_CLASSES[c];
                return (
                  <button
                    key={c}
                    type="button"
                    title={style.label}
                    onClick={() => onUpdateCategory(cat.id, { color: c })}
                    aria-label={`Cor ${style.label} para ${cat.name}`}
                    className={`flex h-6 w-6 items-center justify-center rounded-full border transition-transform cursor-pointer ${
                      active
                        ? "border-[var(--text-primary)] scale-110"
                        : "border-transparent opacity-70 hover:opacity-100"
                    }`}
                  >
                    <span className={`h-3.5 w-3.5 rounded-full ${style.dot}`} />
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* 2-row Criar nova categoria form */}
      <form
        onSubmit={handleAddCategory}
        className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-3.5 space-y-3 overflow-x-hidden"
      >
        <p className="text-xs font-semibold text-[var(--text-primary)]">
          Criar nova categoria
        </p>

        <div className="flex items-center gap-2">
          <input
            type="text"
            maxLength={40}
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              setCreateError(null);
            }}
            placeholder="Ex.: Espiritualidade, Viagens, Negócios..."
            className="cl-input flex-1 min-w-0 rounded-xl px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-4 py-2 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Criar</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-[var(--text-secondary)] mr-0.5">
            Cor:
          </span>
          {CATEGORY_COLOR_OPTIONS.map((c) => {
            const style = GOAL_CATEGORY_COLOR_CLASSES[c];
            return (
              <button
                key={c}
                type="button"
                title={style.label}
                onClick={() => setNewColor(c)}
                aria-label={`Selecionar cor ${style.label}`}
                className={`flex h-6 w-6 items-center justify-center rounded-full border transition-transform cursor-pointer ${
                  newColor === c
                    ? "border-[var(--text-primary)] scale-110"
                    : "border-transparent opacity-70 hover:opacity-100"
                }`}
              >
                <span className={`h-3.5 w-3.5 rounded-full ${style.dot}`} />
              </button>
            );
          })}
        </div>

        {createError && (
          <p className="text-xs text-red-600 dark:text-red-400">
            {createError}
          </p>
        )}
      </form>
    </div>
  );
}

function MilestonesModalContent({
  goal,
  category,
  onToggleMilestone,
  onAddMilestone,
  onDeleteMilestone,
}: {
  goal: Goal2027;
  category: GoalCategoryItem | undefined;
  onToggleMilestone: (milestoneId: string) => void;
  onAddMilestone: (title: string) => void;
  onDeleteMilestone: (milestoneId: string) => void;
}) {
  const [newMilestoneTitle, setNewMilestoneTitle] = useState("");
  const doneCount = goal.milestones.filter((m) => m.completed).length;
  const catLabel = category?.name ?? GOAL_AREA_LABELS[goal.area] ?? "Pessoal";
  const catStyle = category
    ? GOAL_CATEGORY_COLOR_CLASSES[category.color]
    : GOAL_CATEGORY_COLOR_CLASSES.purple;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newMilestoneTitle.trim();
    if (!clean) return;
    onAddMilestone(clean);
    setNewMilestoneTitle("");
  };

  return (
    <div className="space-y-5">
      {/* Header Summary + Live Animated Progress */}
      <div className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catStyle.badge}`}
          >
            {catLabel}
          </span>
          <span className="font-display text-sm font-bold text-[var(--accent-lime-text)] tabular-nums">
            {goal.progress}% ({doneCount}/{goal.milestones.length})
          </span>
        </div>

        <p className="font-display text-base font-bold text-[var(--text-primary)] leading-snug">
          {goal.title}
        </p>

        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[var(--accent-lime-fill)]"
            initial={false}
            animate={{ width: `${goal.progress}%` }}
            transition={{ type: "spring", stiffness: 220, damping: 26 }}
          />
        </div>
      </div>

      {/* Milestones Interactive List */}
      <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
        {goal.milestones.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
            Nenhum marco cadastrado ainda. Adicione o primeiro marco abaixo.
          </p>
        ) : (
          goal.milestones.map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 py-2 hover:border-[var(--border-strong)] transition-colors"
            >
              <button
                type="button"
                onClick={() => onToggleMilestone(m.id)}
                className="flex flex-1 min-w-0 items-center gap-2.5 py-0.5 text-left cursor-pointer"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    m.completed
                      ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                      : "border-[var(--border-strong)]"
                  }`}
                >
                  {m.completed && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                </span>
                <span
                  className={`text-sm ${
                    m.completed
                      ? "line-through text-[var(--text-secondary)]"
                      : "text-[var(--text-primary)] font-medium"
                  }`}
                >
                  {m.title}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onDeleteMilestone(m.id)}
                aria-label={`Remover marco ${m.title}`}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Add New Milestone Form */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={newMilestoneTitle}
          onChange={(e) => setNewMilestoneTitle(e.target.value)}
          placeholder="+ Novo marco prático..."
          aria-label="Adicionar novo marco"
          className="cl-input flex-1 min-w-0 rounded-xl px-3.5 py-2.5 text-xs"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-4 py-2.5 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer shrink-0"
        >
          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
          <span>Adicionar</span>
        </button>
      </form>
    </div>
  );
}

export function GoalsModule() {
  const {
    state,
    todayKey,
    hasCollaborators,
    isReadOnly,
    addGoalCategory,
    updateGoalCategory,
    deleteGoalCategory,
    addGoal,
    updateGoal,
    deleteGoal,
    toggleGoalMilestone,
  } = useCreativeLife();

  const [areaFilter, setAreaFilter] = useState<AreaFilter>("all");
  const [horizonFilter, setHorizonFilter] = useState<HorizonFilter>("all");
  const [sortMode, setSortMode] = useState<GoalSortMode>("urgent");
  const [modalOpen, setModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal2027 | null>(null);
  const [milestonesGoalId, setMilestonesGoalId] = useState<string | null>(null);
  const [expandedGoalIds, setExpandedGoalIds] = useState<
    Record<string, boolean>
  >({});
  const [editingPctGoalId, setEditingPctGoalId] = useState<string | null>(null);
  const [pctDraft, setPctDraft] = useState("");

  const goalCategories = state.goalCategories;

  const goalCategoryMap = useMemo(() => {
    return new Map(goalCategories.map((c) => [c.id, c]));
  }, [goalCategories]);

  const effectiveAreaFilter: AreaFilter =
    areaFilter === "all" || goalCategoryMap.has(areaFilter)
      ? areaFilter
      : "all";

  const toggleExpandMilestones = (goalId: string) => {
    setExpandedGoalIds((prev) => ({
      ...prev,
      [goalId]: !prev[goalId],
    }));
  };

  const commitPctEdit = (goalId: string) => {
    const raw = pctDraft.trim();
    if (raw !== "") {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        updateGoal(goalId, {
          progress: Math.max(0, Math.min(100, Math.round(parsed))),
        });
      }
    }
    setEditingPctGoalId(null);
  };

  const overallProgress = useMemo(() => {
    if (state.goals.length === 0) return 0;
    const sum = state.goals.reduce((acc, g) => acc + g.progress, 0);
    return Math.round(sum / state.goals.length);
  }, [state.goals]);

  const milestoneSummary = useMemo(() => {
    let total = 0;
    let done = 0;
    for (const g of state.goals) {
      total += g.milestones.length;
      done += g.milestones.filter((m) => m.completed).length;
    }
    return { total, done };
  }, [state.goals]);

  const radarData = useMemo<RadarAreaDatum[]>(
    () =>
      goalCategories.map((cat) => {
        const areaGoals = state.goals.filter((g) => g.area === cat.id);
        const avg =
          areaGoals.length > 0
            ? Math.round(
                areaGoals.reduce((acc, g) => acc + g.progress, 0) /
                  areaGoals.length
              )
            : 0;
        return {
          area: cat.id,
          label: cat.name,
          shortLabel: toShortRadarLabel(cat.name),
          color: cat.color,
          progress: avg,
          count: areaGoals.length,
        };
      }),
    [goalCategories, state.goals]
  );

  const filteredGoals = useMemo(() => {
    const list = state.goals.filter((g) => {
      if (effectiveAreaFilter !== "all" && g.area !== effectiveAreaFilter) {
        return false;
      }
      if (horizonFilter !== "all") {
        const resolvedHorizon = inferGoalHorizon(g, todayKey);
        if (resolvedHorizon !== horizonFilter) {
          return false;
        }
      }
      return true;
    });

    const urgencyRank = (g: Goal2027): number => {
      if (g.progress >= 100) return 2_000_000;
      if (!g.targetDate || !DATE_KEY_RE.test(g.targetDate)) return 1_000_000;
      return diffDateKeys(todayKey, g.targetDate);
    };

    return [...list].sort((a, b) => {
      if (sortMode === "urgent") {
        const rankDiff = urgencyRank(a) - urgencyRank(b);
        if (rankDiff !== 0) return rankDiff;
        return a.progress - b.progress;
      }
      if (sortMode === "lowest_progress") {
        const progDiff = a.progress - b.progress;
        if (progDiff !== 0) return progDiff;
        return urgencyRank(a) - urgencyRank(b);
      }
      const aTime = Date.parse(a.createdAt || "") || 0;
      const bTime = Date.parse(b.createdAt || "") || 0;
      return bTime - aTime;
    });
  }, [state.goals, effectiveAreaFilter, horizonFilter, sortMode, todayKey]);

  const activeMilestonesGoal = useMemo(
    () => state.goals.find((g) => g.id === milestonesGoalId) ?? null,
    [state.goals, milestonesGoalId]
  );

  const openCreateModal = () => {
    if (isReadOnly) return;
    setEditingGoal(null);
    setModalOpen(true);
  };

  const openEditModal = (goal: Goal2027) => {
    if (isReadOnly) return;
    setEditingGoal(goal);
    setModalOpen(true);
  };

  const handleSaveGoal = (
    payload: Omit<Goal2027, "id" | "createdAt">,
    editingId?: string
  ) => {
    if (editingId) {
      updateGoal(editingId, payload);
    } else {
      addGoal(payload);
    }
  };

  const handleAddMilestoneInModal = (goal: Goal2027, title: string) => {
    const nextMilestones: GoalMilestone[] = [
      ...goal.milestones,
      { id: `ms-${Date.now().toString(36)}`, title, completed: false },
    ];
    const nextProgress = Math.round(
      (nextMilestones.filter((m) => m.completed).length /
        nextMilestones.length) *
        100
    );
    updateGoal(goal.id, {
      milestones: nextMilestones,
      progress: nextProgress,
    });
  };

  const handleDeleteMilestoneInModal = (
    goal: Goal2027,
    milestoneId: string
  ) => {
    const nextMilestones = goal.milestones.filter((m) => m.id !== milestoneId);
    const nextProgress =
      nextMilestones.length > 0
        ? Math.round(
            (nextMilestones.filter((m) => m.completed).length /
              nextMilestones.length) *
              100
          )
        : goal.progress;
    updateGoal(goal.id, {
      milestones: nextMilestones,
      progress: nextProgress,
    });
  };

  const hasActiveFilters =
    effectiveAreaFilter !== "all" || horizonFilter !== "all";

  return (
    <div className="space-y-6">
      {/* Hero Summary (with integrated Horizon Segmented Control) + Dynamic Life Areas Radar */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <GlassCard padding="md" className="h-full">
          <div className="h-full flex flex-col justify-between gap-5">
            {/* Top Header Row: Eyebrow + Compact Horizon Segmented Control */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--accent-purple-text)]">
                Visão de longo prazo
              </p>

              <div
                role="group"
                aria-label="Filtrar metas por prazo"
                className="inline-flex flex-wrap items-center gap-0.5 rounded-full bg-black/[0.04] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.08] p-0.5"
              >
                {(
                  [
                    { id: "all", label: "Todos" },
                    { id: "3m", label: "3 meses" },
                    { id: "6m", label: "6 meses" },
                    { id: "annual", label: "Anual" },
                  ] as { id: HorizonFilter; label: string }[]
                ).map((opt) => {
                  const active = horizonFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setHorizonFilter(opt.id)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--accent-lime-text)]"
                          : "border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <ProgressRing
                value={overallProgress}
                size={116}
                strokeWidth={10}
                sublabel="Geral"
              />
              <div className="min-w-0">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  Metas
                </h1>
                <p className="mt-1.5 text-sm text-[var(--text-secondary)] leading-relaxed">
                  Transforme objetivos grandes em marcos claros por área da vida
                  e acompanhe sua evolução real no prazo certo.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
                  <span className="rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-1 text-[var(--text-primary)]">
                    {state.goals.length}{" "}
                    {state.goals.length === 1 ? "meta ativa" : "metas ativas"}
                  </span>
                  {milestoneSummary.total > 0 && (
                    <span className="rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-3 py-1 text-[var(--accent-purple-text)]">
                      {milestoneSummary.done}/{milestoneSummary.total} marcos
                      concluídos
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="border-t border-black/[0.06] dark:border-white/[0.06] pt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[var(--text-secondary)]">
                Progresso médio das {goalCategories.length}{" "}
                {goalCategories.length === 1 ? "área da vida" : "áreas da vida"}
              </span>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B8FF00] px-5 py-2.5 font-display text-xs font-bold text-[#09090B] transition-transform hover:scale-[1.01] active:scale-[0.99] cursor-pointer shrink-0"
                >
                  <Plus className="h-4 w-4 stroke-[2.5]" />
                  <span>Nova meta</span>
                </button>
              )}
            </div>
          </div>
        </GlassCard>

        <GlassCard padding="none" className="h-full py-4 px-5">
          <LifeAreasRadarChart
            data={radarData}
            onSelectArea={(area) =>
              setAreaFilter((prev) => (prev === area ? "all" : area))
            }
          />
        </GlassCard>
      </section>

      {/* Unified Single-Row Filter & Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAreaFilter("all")}
            className={`relative rounded-full border px-4 py-2 font-display text-xs font-semibold transition-colors cursor-pointer ${
              effectiveAreaFilter === "all"
                ? "border-transparent text-[#09090B]"
                : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {effectiveAreaFilter === "all" && (
              <motion.span
                layoutId="goalAreaFilter"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-full bg-[#B8FF00]"
              />
            )}
            <span className="relative z-10">Todas</span>
          </button>

          {goalCategories.map((cat) => {
            const active = effectiveAreaFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setAreaFilter(cat.id)}
                className={`relative rounded-full border px-4 py-2 font-display text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "border-transparent text-[#09090B]"
                    : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="goalAreaFilter"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#B8FF00]"
                  />
                )}
                <span className="relative z-10">{cat.name}</span>
              </button>
            );
          })}

          {!isReadOnly && (
            <button
              type="button"
              onClick={() => setCategoryModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3.5 py-2 font-display text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-lime-border)] hover:text-[var(--accent-lime-text)] transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Categoria</span>
            </button>
          )}
        </div>

        <GlassSelect
          variant="pill"
          leadingIcon={
            <ArrowUpDown className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
          }
          value={sortMode}
          onChange={(val) => setSortMode(val as GoalSortMode)}
          ariaLabel="Ordenar metas"
          className="shrink-0"
          options={[
            { value: "urgent", label: "Mais urgentes" },
            { value: "lowest_progress", label: "Menor progresso" },
            { value: "recent", label: "Recentes" },
          ]}
        />
      </div>

      {/* Uniform-Alignment Goals Grid */}
      {filteredGoals.length === 0 ? (
        <GlassCard padding="lg" className="text-center">
          <Target className="mx-auto h-7 w-7 text-[var(--accent-lime-text)]" />
          <h2 className="mt-3 font-display text-lg font-bold text-[var(--text-primary)]">
            {hasActiveFilters
              ? "Nenhuma meta encontrada com estes filtros"
              : "Nenhuma meta cadastrada ainda"}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {hasActiveFilters
              ? "Limpe os filtros ativos ou crie uma nova meta para este objetivo."
              : "Crie sua primeira meta para começar a medir seu avanço."}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setAreaFilter("all");
                  setHorizonFilter("all");
                }}
                className="rounded-full border border-[var(--border-strong)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                Limpar filtros
              </button>
            )}
            {!isReadOnly && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 rounded-full bg-[#B8FF00] px-5 py-2.5 font-display text-xs font-bold text-[#09090B] cursor-pointer"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>Nova meta</span>
              </button>
            )}
          </div>
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {filteredGoals.map((goal) => {
            const hasMilestones = goal.milestones.length > 0;
            const doneMilestones = goal.milestones.filter(
              (m) => m.completed
            ).length;
            const isExpanded = Boolean(expandedGoalIds[goal.id]);

            const category = goalCategoryMap.get(goal.area);
            const categoryName =
              category?.name ?? GOAL_AREA_LABELS[goal.area] ?? "Pessoal";
            const categoryStyle = category
              ? GOAL_CATEGORY_COLOR_CLASSES[category.color]
              : GOAL_CATEGORY_COLOR_CLASSES.purple;

            const countdown = getCountdownInfo(goal, todayKey);

            return (
              <GlassCard key={goal.id} padding="md" className="h-full">
                <div className="h-full flex flex-col justify-between">
                  {/* Top Section */}
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold max-w-full ${categoryStyle.badge}`}
                        >
                          <span className="truncate">{categoryName}</span>
                        </span>

                        {countdown && (
                          <span
                            title={countdown.tooltip}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${COUNTDOWN_TONE_CLASSES[countdown.tone]}`}
                          >
                            {countdown.tone === "done" ? (
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                            ) : countdown.tone === "overdue" ? (
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                            ) : (
                              <Calendar className="h-3 w-3 shrink-0" />
                            )}
                            <span>{countdown.label}</span>
                          </span>
                        )}
                      </div>

                      {!isReadOnly && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditModal(goal)}
                            aria-label={`Editar meta ${goal.title}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteGoal(goal.id)}
                            aria-label={`Excluir meta ${goal.title}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {hasMilestones ? (
                      <button
                        type="button"
                        onClick={() => toggleExpandMilestones(goal.id)}
                        aria-expanded={isExpanded}
                        className="mt-3 text-left group/title cursor-pointer w-full"
                      >
                        <h2 className="font-display text-lg font-bold text-[var(--text-primary)] group-hover/title:text-[var(--accent-lime-text)] transition-colors">
                          {goal.title}
                        </h2>
                      </button>
                    ) : (
                      <h2 className="mt-3 font-display text-lg font-bold text-[var(--text-primary)]">
                        {goal.title}
                      </h2>
                    )}

                    {goal.description && (
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)] line-clamp-2">
                        {goal.description}
                      </p>
                    )}

                    {hasCollaborators && goal.updatedByName && (
                      <p className="mt-1.5 text-[10px] text-[var(--text-secondary)]">
                        Editado por {goal.updatedByName}
                      </p>
                    )}
                  </div>

                  {/* Fixed Bottom Progress Section (Single Progress Bar) */}
                  {!hasMilestones ? (
                    <div className="mt-auto pt-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 min-h-[28px]">
                        {!isReadOnly && editingPctGoalId === goal.id ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              autoFocus
                              value={pctDraft}
                              onChange={(e) => setPctDraft(e.target.value)}
                              onBlur={() => commitPctEdit(goal.id)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  commitPctEdit(goal.id);
                                } else if (e.key === "Escape") {
                                  e.preventDefault();
                                  setEditingPctGoalId(null);
                                }
                              }}
                              aria-label={`Digitar progresso exato de ${goal.title}`}
                              className="cl-input w-16 rounded-lg px-2 py-0.5 font-display text-base font-bold tabular-nums"
                            />
                            <span className="font-display text-sm font-bold text-[var(--accent-lime-text)]">
                              %
                            </span>
                          </div>
                        ) : isReadOnly ? (
                          <span className="font-display text-xl font-bold text-[var(--accent-lime-text)] tabular-nums">
                            {goal.progress}%
                          </span>
                        ) : (
                          <button
                            type="button"
                            title="Clique para digitar o percentual exato"
                            onClick={() => {
                              setEditingPctGoalId(goal.id);
                              setPctDraft(String(goal.progress));
                            }}
                            className="group/pct inline-flex items-baseline gap-1.5 rounded-lg px-1 -ml-1 hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                          >
                            <span className="font-display text-xl font-bold text-[var(--accent-lime-text)] tabular-nums underline decoration-dashed decoration-[var(--accent-lime-border)] underline-offset-4 group-hover/pct:decoration-solid">
                              {goal.progress}%
                            </span>
                            <span className="text-[11px] text-[var(--text-secondary)] opacity-80">
                              editar
                            </span>
                          </button>
                        )}

                        {goal.progress < 100 ? (
                          !isReadOnly ? (
                            <button
                              type="button"
                              onClick={() =>
                                updateGoal(goal.id, { progress: 100 })
                              }
                              aria-label={`Marcar meta ${goal.title} como 100% concluída`}
                              className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-2.5 py-1 font-display text-[11px] font-bold text-[var(--accent-lime-text)] hover:bg-[#B8FF00] hover:text-[#09090B] transition-colors cursor-pointer"
                            >
                              <Check className="h-3 w-3 stroke-[3]" />
                              <span>Concluir</span>
                            </button>
                          ) : null
                        ) : (
                          <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full bg-[#B8FF00] px-2.5 py-1 font-display text-[11px] font-bold text-[#09090B]">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Concluída</span>
                          </span>
                        )}
                      </div>

                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        disabled={isReadOnly}
                        value={goal.progress}
                        onChange={(e) =>
                          updateGoal(goal.id, {
                            progress: Number(e.target.value),
                          })
                        }
                        aria-label={`Ajustar progresso de ${goal.title}`}
                        style={
                          {
                            "--range-pct": `${goal.progress}%`,
                          } as React.CSSProperties
                        }
                        className={`cl-range ${isReadOnly ? "opacity-80 cursor-default" : ""}`}
                      />
                    </div>
                  ) : (
                    <div className="mt-auto pt-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 min-h-[28px]">
                        <span className="font-display text-xl font-bold text-[var(--accent-lime-text)] tabular-nums">
                          {goal.progress}%
                        </span>

                        <button
                          type="button"
                          onClick={() => toggleExpandMilestones(goal.id)}
                          aria-expanded={isExpanded}
                          className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border px-3 py-1 font-display text-[11px] font-semibold transition-colors tabular-nums cursor-pointer ${
                            isExpanded
                              ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                              : "border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)] hover:border-[var(--accent-lime-border)] hover:text-[var(--accent-lime-text)]"
                          }`}
                        >
                          <CheckSquare className="h-3 w-3 shrink-0" />
                          <span>
                            {doneMilestones}/{goal.milestones.length} marcos
                          </span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                              isExpanded ? "rotate-180" : "rotate-0"
                            }`}
                          />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleExpandMilestones(goal.id)}
                        aria-label={
                          isExpanded
                            ? `Recolher marcos de ${goal.title}`
                            : `Expandir marcos de ${goal.title}`
                        }
                        className="block w-full py-1 cursor-pointer"
                      >
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
                          <motion.div
                            className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[var(--accent-lime-fill)]"
                            initial={false}
                            animate={{ width: `${goal.progress}%` }}
                            transition={{
                              type: "spring",
                              stiffness: 220,
                              damping: 26,
                            }}
                          />
                        </div>
                      </button>

                      {/* Inline Expandable Milestones Checklist */}
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            key="inline-milestones"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{
                              duration: 0.22,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            className="overflow-hidden"
                          >
                            <div className="pt-2.5 mt-1 border-t border-[var(--border-glass)] space-y-1.5">
                              {goal.milestones.map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  disabled={isReadOnly}
                                  onClick={() =>
                                    toggleGoalMilestone(goal.id, m.id)
                                  }
                                  className={`w-full flex items-start gap-2.5 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-2 text-left transition-colors ${
                                    isReadOnly
                                      ? "cursor-default"
                                      : "hover:border-[var(--border-strong)] cursor-pointer"
                                  }`}
                                >
                                  <span
                                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                      m.completed
                                        ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                                        : "border-[var(--border-strong)]"
                                    }`}
                                  >
                                    {m.completed && (
                                      <Check className="h-3 w-3 stroke-[3]" />
                                    )}
                                  </span>
                                  <span
                                    className={`text-xs leading-snug break-words min-w-0 ${
                                      m.completed
                                        ? "line-through text-[var(--text-secondary)]"
                                        : "text-[var(--text-primary)] font-medium"
                                    }`}
                                  >
                                    {m.title}
                                  </span>
                                </button>
                              ))}

                              {!isReadOnly && (
                                <div className="pt-1.5 flex items-center justify-end">
                                  <button
                                    type="button"
                                    onClick={() => setMilestonesGoalId(goal.id)}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass)] px-3 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-lime-border)] hover:text-[var(--accent-lime-text)] transition-colors cursor-pointer"
                                  >
                                    <SlidersHorizontal className="h-3 w-3" />
                                    <span>Gerenciar marcos</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* Gerenciar Categorias Modal (matching Gerenciar Etiquetas pattern) */}
      <GlassModal
        open={categoryModalOpen}
        onClose={() => setCategoryModalOpen(false)}
        title="Gerenciar categorias"
        description="Crie, renomeie, troque cores ou exclua áreas da sua aba de Metas."
        maxWidthClass="max-w-lg"
        bodyClassName="pb-8"
      >
        {categoryModalOpen && (
          <CategoryManagerContent
            categories={goalCategories}
            onAddCategory={addGoalCategory}
            onUpdateCategory={updateGoalCategory}
            onDeleteCategory={deleteGoalCategory}
          />
        )}
      </GlassModal>

      {/* Dedicated Milestones Modal */}
      <GlassModal
        open={Boolean(activeMilestonesGoal)}
        onClose={() => setMilestonesGoalId(null)}
        title="Marcos da meta"
        description="Marque etapas concluídas ou adicione novos marcos para atualizar o progresso automaticamente."
        maxWidthClass="max-w-lg"
        footer={
          activeMilestonesGoal ? (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = activeMilestonesGoal;
                  setMilestonesGoalId(null);
                  openEditModal(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Editar meta</span>
              </button>

              <button
                type="button"
                onClick={() => setMilestonesGoalId(null)}
                className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Fechar
              </button>
            </div>
          ) : undefined
        }
      >
        {activeMilestonesGoal && (
          <MilestonesModalContent
            key={activeMilestonesGoal.id}
            goal={activeMilestonesGoal}
            category={goalCategoryMap.get(activeMilestonesGoal.area)}
            onToggleMilestone={(msId) =>
              toggleGoalMilestone(activeMilestonesGoal.id, msId)
            }
            onAddMilestone={(msTitle) =>
              handleAddMilestoneInModal(activeMilestonesGoal, msTitle)
            }
            onDeleteMilestone={(msId) =>
              handleDeleteMilestoneInModal(activeMilestonesGoal, msId)
            }
          />
        )}
      </GlassModal>

      {/* Create / Edit Goal Modal (clean non-leaking footer via GlassModal) */}
      <GlassModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGoal ? "Editar meta" : "Nova meta"}
        description="Defina a área da vida, o prazo desejado e, se quiser, marcos práticos."
        footer={
          <div className="flex items-center justify-between gap-2">
            {editingGoal ? (
              <button
                type="button"
                onClick={() => {
                  deleteGoal(editingGoal.id);
                  setModalOpen(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/15 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Excluir meta</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form={GOAL_EDITOR_FORM_ID}
                className="rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-5 py-2 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer"
              >
                {editingGoal ? "Salvar meta" : "Criar meta"}
              </button>
            </div>
          </div>
        }
      >
        {modalOpen && (
          <GoalFormContent
            key={editingGoal?.id ?? "new-goal"}
            formId={GOAL_EDITOR_FORM_ID}
            editingGoal={editingGoal}
            todayKey={todayKey}
            goalCategories={goalCategories}
            onAddCategory={addGoalCategory}
            onClose={() => setModalOpen(false)}
            onSave={handleSaveGoal}
          />
        )}
      </GlassModal>
    </div>
  );
}
