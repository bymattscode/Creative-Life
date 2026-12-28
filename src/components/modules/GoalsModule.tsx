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
  Clock,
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
  "purple",
  "lime",
  "emerald",
  "sky",
  "amber",
  "rose",
];

type AreaFilter = "all" | GoalArea;
type HorizonFilter = "all" | "3m" | "6m" | "annual";
type GoalSortMode = "urgent" | "lowest_progress" | "recent";

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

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

interface RunningTimeInfo {
  elapsedPct: number;
  summaryText: string;
  targetLabel: string;
  isOverdue: boolean;
}

function getRunningTimeInfo(
  goal: Goal2027,
  todayKey: string
): RunningTimeInfo | null {
  if (goal.progress >= 100) return null;
  if (!goal.targetDate || !DATE_KEY_RE.test(goal.targetDate)) return null;
  const createdKey = extractCreatedDateKey(goal.createdAt);
  if (!createdKey) return null;

  const daysRemaining = diffDateKeys(todayKey, goal.targetDate);
  const totalDays = Math.max(
    1,
    daysRemaining,
    diffDateKeys(createdKey, goal.targetDate)
  );
  const elapsedDays = Math.max(
    0,
    Math.min(totalDays, diffDateKeys(createdKey, todayKey))
  );
  const elapsedPct =
    daysRemaining < 0
      ? 100
      : Math.max(2, Math.min(100, Math.round((elapsedDays / totalDays) * 100)));
  const targetLabel = formatTargetDateLabel(goal.targetDate, todayKey);

  if (daysRemaining < 0) {
    const overdue = Math.abs(daysRemaining);
    return {
      elapsedPct: 100,
      summaryText: `Prazo encerrado há ${overdue} ${overdue === 1 ? "dia" : "dias"}`,
      targetLabel,
      isOverdue: true,
    };
  }

  if (daysRemaining === 0) {
    return {
      elapsedPct: 100,
      summaryText: "Último dia do prazo",
      targetLabel,
      isOverdue: false,
    };
  }

  return {
    elapsedPct,
    summaryText: `${daysRemaining === 1 ? "Resta" : "Restam"} ${daysRemaining} de ${totalDays} ${totalDays === 1 ? "dia" : "dias"}`,
    targetLabel,
    isOverdue: false,
  };
}

const COUNTDOWN_TONE_CLASSES: Record<CountdownBadgeInfo["tone"], string> = {
  done: "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]",
  overdue:
    "border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300",
  today:
    "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300",
  soon: "border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300",
  normal:
    "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]",
};

interface GoalFormModalProps {
  open: boolean;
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
  onDelete?: (id: string) => void;
}

function GoalFormContent({
  editingGoal,
  todayKey,
  goalCategories,
  onAddCategory,
  onClose,
  onSave,
  onDelete,
}: Omit<GoalFormModalProps, "open">) {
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
  const [area, setArea] = useState<GoalArea>(editingGoal?.area ?? defaultArea);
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const computedProgress =
      milestones.length > 0
        ? Math.round(
            (milestones.filter((m) => m.completed).length / milestones.length) *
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
        milestones,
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
    <form onSubmit={handleSubmit} className="space-y-4">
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
          <div className="rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3 space-y-2.5">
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
                className="rounded-xl bg-[#B8FF00] px-3 py-1.5 font-display text-xs font-bold text-[#09090B] shrink-0 cursor-pointer"
              >
                Criar
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {CATEGORY_COLOR_OPTIONS.map((colorKey) => {
                const style = GOAL_CATEGORY_COLOR_CLASSES[colorKey];
                const selected = newAreaColor === colorKey;
                return (
                  <button
                    key={colorKey}
                    type="button"
                    onClick={() => setNewAreaColor(colorKey)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      selected
                        ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--text-primary)]"
                        : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`}
                    />
                    <span className="truncate">{style.label}</span>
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

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {horizonShortcuts.map((shortcut) => {
            const active = horizon === shortcut.id;
            return (
              <button
                key={shortcut.id}
                type="button"
                onClick={() => handleSelectHorizon(shortcut.id)}
                className={`rounded-xl border px-2.5 py-1.5 font-display text-[11px] font-semibold transition-colors cursor-pointer ${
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

      {/* Milestones Editor */}
      <div className="space-y-2.5 pt-2 border-t border-[var(--border-glass)]">
        <label className="block text-xs font-medium text-[var(--text-primary)]">
          Marcos e submetas (opcional)
        </label>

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

        <div className="space-y-1.5 max-h-40 overflow-y-auto">
          {milestones.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-2"
            >
              <span className="text-xs text-[var(--text-primary)] truncate">
                {m.title}
              </span>
              <button
                type="button"
                onClick={() =>
                  setMilestones((prev) =>
                    prev.filter((item) => item.id !== m.id)
                  )
                }
                aria-label={`Remover marco ${m.title}`}
                className="text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-3 border-t border-[var(--border-glass)] flex items-center justify-between gap-2">
        {editingGoal && onDelete ? (
          <button
            type="button"
            onClick={() => {
              onDelete(editingGoal.id);
              onClose();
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
            onClick={onClose}
            className="rounded-full border border-[var(--border-strong)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="rounded-full bg-[#B8FF00] px-5 py-2 font-display text-xs font-bold text-[#09090B] lime-glow cursor-pointer"
          >
            {editingGoal ? "Salvar meta" : "Criar meta"}
          </button>
        </div>
      </div>
    </form>
  );
}

function CategoryManagerContent({
  categories,
  goals,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onClose,
}: {
  categories: GoalCategoryItem[];
  goals: Goal2027[];
  onAddCategory: (
    name: string,
    color: GoalCategoryColor
  ) => GoalCategoryItem | null;
  onUpdateCategory: (
    id: string,
    patch: { name?: string; color?: GoalCategoryColor }
  ) => void;
  onDeleteCategory: (id: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<GoalCategoryColor>("purple");
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState<GoalCategoryColor>("purple");
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const customCategories = categories.filter((c) => !c.isDefault);
  const defaultCategories = categories.filter((c) => c.isDefault);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError("Informe um nome para a categoria.");
      return;
    }
    const created = onAddCategory(clean, color);
    if (!created) {
      setError("Já existe uma categoria com esse nome.");
      return;
    }
    setName("");
    setError(null);
  };

  const startEdit = (cat: GoalCategoryItem) => {
    setConfirmDeleteId(null);
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditColor(cat.color);
    setEditError(null);
  };

  const saveEdit = (catId: string) => {
    const clean = editName.trim();
    if (!clean) {
      setEditError("Informe um nome para a categoria.");
      return;
    }
    const isDuplicate = categories.some(
      (c) =>
        c.id !== catId && c.name.trim().toLowerCase() === clean.toLowerCase()
    );
    if (isDuplicate) {
      setEditError("Já existe uma categoria com esse nome.");
      return;
    }
    onUpdateCategory(catId, { name: clean, color: editColor });
    setEditError(null);
    setEditingId(null);
  };

  return (
    <div className="space-y-5">
      {/* Create Form */}
      <form onSubmit={handleCreate} className="space-y-3">
        <div>
          <label
            htmlFor="new-goal-cat-name"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Nova categoria personalizada
          </label>
          <input
            id="new-goal-cat-name"
            type="text"
            maxLength={40}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="Ex.: Espiritualidade, Viagens, Negócios..."
            className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[var(--text-secondary)]">
            Cor da etiqueta
          </span>
          <div className="grid grid-cols-3 gap-2">
            {CATEGORY_COLOR_OPTIONS.map((colorKey) => {
              const style = GOAL_CATEGORY_COLOR_CLASSES[colorKey];
              const selected = color === colorKey;
              return (
                <button
                  key={colorKey}
                  type="button"
                  onClick={() => setColor(colorKey)}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    selected
                      ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--text-primary)]"
                      : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`}
                  />
                  <span className="truncate">{style.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
        )}

        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#B8FF00] px-4 py-2 font-display text-xs font-bold text-[#09090B] lime-glow cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
          <span>Adicionar categoria</span>
        </button>
      </form>

      {/* Custom Categories List */}
      <div className="space-y-2.5 pt-4 border-t border-[var(--border-glass)]">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Suas categorias ({customCategories.length})
          </h3>
        </div>

        {customCategories.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3.5 py-4 text-center text-xs text-[var(--text-secondary)]">
            Nenhuma categoria personalizada ainda. Crie uma acima para expandir seu radar de áreas.
          </p>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
            {customCategories.map((cat) => {
              const style = GOAL_CATEGORY_COLOR_CLASSES[cat.color];
              const linkedCount = goals.filter((g) => g.area === cat.id).length;
              const isEditing = editingId === cat.id;
              const isConfirmingDelete = confirmDeleteId === cat.id;

              return (
                <div
                  key={cat.id}
                  className="rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3 space-y-2.5"
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        maxLength={40}
                        value={editName}
                        onChange={(e) => {
                          setEditName(e.target.value);
                          setEditError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            saveEdit(cat.id);
                          }
                        }}
                        aria-label="Renomear categoria"
                        className="cl-input w-full rounded-lg px-3 py-1.5 text-xs"
                      />
                      {editError && (
                        <p className="text-[11px] text-red-600 dark:text-red-400">
                          {editError}
                        </p>
                      )}
                      <div className="grid grid-cols-3 gap-1.5">
                        {CATEGORY_COLOR_OPTIONS.map((colorKey) => {
                          const cStyle = GOAL_CATEGORY_COLOR_CLASSES[colorKey];
                          const sel = editColor === colorKey;
                          return (
                            <button
                              key={colorKey}
                              type="button"
                              onClick={() => setEditColor(colorKey)}
                              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                                sel
                                  ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--text-primary)]"
                                  : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)]"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`h-2 w-2 shrink-0 rounded-full ${cStyle.dot}`}
                              />
                              <span className="truncate">{cStyle.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditError(null);
                          }}
                          className="rounded-full border border-[var(--border-strong)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(cat.id)}
                          className="rounded-full bg-[#B8FF00] px-3 py-1 font-display text-[11px] font-bold text-[#09090B] cursor-pointer"
                        >
                          Salvar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            aria-hidden="true"
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`}
                          />
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {cat.name}
                          </span>
                          <span className="text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0">
                            ({linkedCount})
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(cat)}
                            aria-label={`Renomear categoria ${cat.name}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId((prev) =>
                                prev === cat.id ? null : cat.id
                              )
                            }
                            aria-label={`Excluir categoria ${cat.name}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {isConfirmingDelete && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-2">
                          <span className="text-[11px] text-red-700 dark:text-red-300">
                            {linkedCount > 0
                              ? `${linkedCount} ${linkedCount === 1 ? "meta vinculada vai" : "metas vinculadas vão"} para Pessoal.`
                              : "Excluir esta categoria? Metas futuras podem usar Pessoal."}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteCategory(cat.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-full bg-red-600 hover:bg-red-500 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Default Categories Note */}
      <div className="space-y-1.5 pt-3 border-t border-[var(--border-glass)]">
        <p className="text-[11px] font-medium text-[var(--text-secondary)]">
          Categorias padrão (fixas):
        </p>
        <div className="flex flex-wrap gap-1.5">
          {defaultCategories.map((cat) => {
            const style = GOAL_CATEGORY_COLOR_CLASSES[cat.color];
            return (
              <span
                key={cat.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)]"
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${style.dot}`}
                />
                {cat.name}
              </span>
            );
          })}
        </div>
      </div>

      <div className="pt-2 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-full border border-[var(--border-strong)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
        >
          Concluir
        </button>
      </div>
    </div>
  );
}

function MilestonesModalContent({
  goal,
  category,
  onToggleMilestone,
  onAddMilestone,
  onDeleteMilestone,
  onEditGoal,
  onClose,
}: {
  goal: Goal2027;
  category: GoalCategoryItem | undefined;
  onToggleMilestone: (milestoneId: string) => void;
  onAddMilestone: (title: string) => void;
  onDeleteMilestone: (milestoneId: string) => void;
  onEditGoal: () => void;
  onClose: () => void;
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
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catStyle.badge}`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${catStyle.dot}`}
            />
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
          className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#B8FF00] px-4 py-2.5 font-display text-xs font-bold text-[#09090B] lime-glow cursor-pointer shrink-0"
        >
          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
          <span>Adicionar</span>
        </button>
      </form>

      {/* Footer */}
      <div className="pt-3 border-t border-[var(--border-glass)] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onEditGoal}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
        >
          <Edit3 className="h-3.5 w-3.5" />
          <span>Editar meta</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="rounded-full border border-[var(--border-strong)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
        >
          Fechar
        </button>
      </div>
    </div>
  );
}

export function GoalsModule() {
  const {
    state,
    todayKey,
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
      // "recent"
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
    setEditingGoal(null);
    setModalOpen(true);
  };

  const openEditModal = (goal: Goal2027) => {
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
      {/* Hero Summary + Dynamic Life Areas Radar Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <GlassCard padding="md" className="h-full">
          <div className="h-full flex flex-col justify-center gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <ProgressRing
                value={overallProgress}
                size={116}
                strokeWidth={10}
                sublabel="Geral"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--accent-purple-text)]">
                  Visão de longo prazo
                </p>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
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
                Progresso médio das {goalCategories.length} áreas da vida
              </span>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B8FF00] px-5 py-2.5 font-display text-xs font-bold text-[#09090B] lime-glow transition-transform hover:scale-[1.01] active:scale-[0.99] cursor-pointer shrink-0"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>Nova meta</span>
              </button>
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

      {/* Primary Area Filter Pills + Compact Category Manager Trigger */}
      <div className="space-y-3">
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
                className="absolute inset-0 rounded-full bg-[#B8FF00] lime-glow"
              />
            )}
            <span className="relative z-10">Todas</span>
          </button>

          {goalCategories.map((cat) => {
            const active = effectiveAreaFilter === cat.id;
            const colorStyle = GOAL_CATEGORY_COLOR_CLASSES[cat.color];
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setAreaFilter(cat.id)}
                className={`relative inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 font-display text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "border-transparent text-[#09090B]"
                    : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="goalAreaFilter"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#B8FF00] lime-glow"
                  />
                )}
                <span
                  aria-hidden="true"
                  className={`relative z-10 h-1.5 w-1.5 rounded-full ${
                    active ? "bg-[#09090B]" : colorStyle.dot
                  }`}
                />
                <span className="relative z-10">{cat.name}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setCategoryModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3.5 py-2 font-display text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-lime-border)] hover:text-[var(--accent-lime-text)] transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Categoria</span>
          </button>
        </div>

        {/* Discreet Secondary Bar: Horizon Filter + Sort Select */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] mr-1">
              <Clock className="h-3 w-3" />
              <span>Prazo:</span>
            </span>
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
                  onClick={() => setHorizonFilter(opt.id)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                      : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] shrink-0">
              <ArrowUpDown className="h-3 w-3" />
              <span>Ordenar:</span>
            </span>
            <div className="w-40">
              <GlassSelect
                size="sm"
                value={sortMode}
                onChange={(val) => setSortMode(val as GoalSortMode)}
                ariaLabel="Ordenar metas"
                options={[
                  { value: "urgent", label: "Mais urgentes" },
                  { value: "lowest_progress", label: "Menor progresso" },
                  { value: "recent", label: "Recentes" },
                ]}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Goals Grid (items-start prevents expanding one card from stretching neighbor) */}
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
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-full bg-[#B8FF00] px-5 py-2.5 font-display text-xs font-bold text-[#09090B] lime-glow cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Nova meta</span>
            </button>
          </div>
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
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
            const runningTime = getRunningTimeInfo(goal, todayKey);

            return (
              <GlassCard key={goal.id} padding="md">
                <div className="flex flex-col justify-between gap-4">
                  {/* Top Section */}
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold max-w-full ${categoryStyle.badge}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${categoryStyle.dot}`}
                          />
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

                    {/* Discreet Running-Time Micro Indicator */}
                    {runningTime && (
                      <div className="mt-3 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
                          <span>{runningTime.summaryText}</span>
                          <span>Alvo: {runningTime.targetLabel}</span>
                        </div>
                        <div
                          aria-hidden="true"
                          className="h-1 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]"
                        >
                          <div
                            className={`h-full rounded-full transition-all ${
                              runningTime.isOverdue
                                ? "bg-red-500/75"
                                : "bg-[var(--text-muted)]/60"
                            }`}
                            style={{ width: `${runningTime.elapsedPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Bottom Progress Section */}
                  {!hasMilestones ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 min-h-[28px]">
                        {editingPctGoalId === goal.id ? (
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
                          <button
                            type="button"
                            onClick={() =>
                              updateGoal(goal.id, { progress: 100 })
                            }
                            aria-label={`Marcar meta ${goal.title} como 100% concluída`}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-2.5 py-1 font-display text-[11px] font-bold text-[var(--accent-lime-text)] hover:bg-[#B8FF00] hover:text-[#09090B] transition-colors cursor-pointer"
                          >
                            <Check className="h-3 w-3 stroke-[3]" />
                            <span>Concluir</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#B8FF00] px-2.5 py-1 font-display text-[11px] font-bold text-[#09090B]">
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
                        className="cl-range"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 min-h-[28px]">
                        <span className="font-display text-xl font-bold text-[var(--accent-lime-text)] tabular-nums">
                          {goal.progress}%
                        </span>

                        <button
                          type="button"
                          onClick={() => toggleExpandMilestones(goal.id)}
                          aria-expanded={isExpanded}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-display text-[11px] font-semibold transition-colors tabular-nums cursor-pointer ${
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
                                  onClick={() =>
                                    toggleGoalMilestone(goal.id, m.id)
                                  }
                                  className="w-full flex items-start gap-2.5 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-2 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer"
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

      {/* Category Manager Modal */}
      <GlassModal
        open={categoryModalOpen}
        onClose={() => setCategoryModalOpen(false)}
        title="Categorias de metas"
        description="Crie, renomeie ou remova áreas personalizadas para o seu radar de metas."
        maxWidthClass="max-w-md"
      >
        {categoryModalOpen && (
          <CategoryManagerContent
            categories={goalCategories}
            goals={state.goals}
            onAddCategory={addGoalCategory}
            onUpdateCategory={updateGoalCategory}
            onDeleteCategory={deleteGoalCategory}
            onClose={() => setCategoryModalOpen(false)}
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
            onEditGoal={() => {
              const target = activeMilestonesGoal;
              setMilestonesGoalId(null);
              openEditModal(target);
            }}
            onClose={() => setMilestonesGoalId(null)}
          />
        )}
      </GlassModal>

      {/* Create / Edit Goal Modal */}
      <GlassModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGoal ? "Editar meta" : "Nova meta"}
        description="Defina a área da vida, o prazo desejado e, se quiser, marcos práticos."
      >
        {modalOpen && (
          <GoalFormContent
            key={editingGoal?.id ?? "new-goal"}
            editingGoal={editingGoal}
            todayKey={todayKey}
            goalCategories={goalCategories}
            onAddCategory={addGoalCategory}
            onClose={() => setModalOpen(false)}
            onSave={handleSaveGoal}
            onDelete={deleteGoal}
          />
        )}
      </GlassModal>
    </div>
  );
}
