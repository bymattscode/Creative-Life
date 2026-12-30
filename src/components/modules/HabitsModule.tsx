"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  BookOpen,
  Brain,
  Check,
  Droplets,
  Dumbbell,
  Edit3,
  Eye,
  EyeOff,
  Flame,
  Minus,
  Moon,
  Pill,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { useTheme } from "@/context/ThemeContext";
import {
  computeHabitCompletionRate,
  countCompletedHabits,
  getFullYearHeatmapData,
  getWeekDays,
  isHabitCompleted,
} from "@/lib/date-utils";
import type { HabitDefinition, HabitIcon, HabitKind } from "@/lib/storage";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassModal } from "@/components/ui/GlassModal";
import { UserAvatar } from "@/components/ui/UserAvatar";

const HABIT_ICON_MAP: Record<
  HabitIcon,
  React.ComponentType<{ className?: string }>
> = {
  pill: Pill,
  droplets: Droplets,
  dumbbell: Dumbbell,
  book: BookOpen,
  brain: Brain,
  sparkles: Sparkles,
  flame: Flame,
  moon: Moon,
};

const ICON_OPTIONS: { id: HabitIcon; label: string }[] = [
  { id: "sparkles", label: "Estrela" },
  { id: "pill", label: "Suplemento" },
  { id: "droplets", label: "Água" },
  { id: "dumbbell", label: "Treino" },
  { id: "brain", label: "Estudo" },
  { id: "book", label: "Leitura" },
  { id: "flame", label: "Energia" },
  { id: "moon", label: "Sono" },
];

function getHeatmapCellStyle(
  rate: number,
  isFuture: boolean,
  isLight: boolean
): string {
  if (isFuture) {
    return isLight
      ? "bg-slate-200/40 border-slate-200/60 opacity-45"
      : "bg-white/[0.02] border-white/[0.03] opacity-40";
  }
  if (rate <= 0) {
    return isLight
      ? "bg-slate-200/80 border-slate-300/70"
      : "bg-white/[0.05] border-white/[0.06]";
  }
  if (rate <= 0.25) {
    return isLight
      ? "bg-lime-200 border-lime-300"
      : "bg-[#B8FF00]/20 border-[#B8FF00]/25";
  }
  if (rate <= 0.5) {
    return isLight
      ? "bg-lime-300 border-lime-400"
      : "bg-[#B8FF00]/42 border-[#B8FF00]/45";
  }
  if (rate <= 0.75) {
    return isLight
      ? "bg-lime-500 border-lime-600"
      : "bg-[#B8FF00]/72 border-[#B8FF00]/75";
  }
  return isLight
    ? "bg-[#65A30D] border-[#4D7C0F]"
    : "bg-[#B8FF00] border-[#B8FF00]";
}

function mapActionCountToIntensity(count: number): number {
  if (count <= 0) return 0;
  if (count === 1) return 0.25;
  if (count <= 3) return 0.5;
  if (count <= 5) return 0.75;
  return 1;
}

function formatQuantitativeValue(habit: HabitDefinition, value: number): string {
  if (habit.isWater || habit.unit === "ml") {
    return `${(value / 1000).toFixed(2)}L / ${(habit.dailyTarget / 1000).toFixed(1)}L`;
  }
  return `${value} / ${habit.dailyTarget} ${habit.unit ?? ""}`.trim();
}

function HabitFormContent({
  formId,
  editingHabit,
  onClose,
  onSave,
}: {
  formId: string;
  editingHabit: HabitDefinition | null;
  onClose: () => void;
  onSave: (
    payload: Omit<HabitDefinition, "id">,
    editingId?: string
  ) => void;
}) {
  const [name, setName] = useState(editingHabit?.name ?? "");
  const [kind, setKind] = useState<HabitKind>(editingHabit?.kind ?? "boolean");
  const [target, setTarget] = useState(
    String(editingHabit?.dailyTarget ?? 30)
  );
  const [unit, setUnit] = useState(editingHabit?.unit ?? "min");
  const [icon, setIcon] = useState<HabitIcon>(editingHabit?.icon ?? "sparkles");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    onSave(
      {
        name: clean,
        kind,
        dailyTarget:
          kind === "quantitative" ? Math.max(1, Number(target) || 1) : 1,
        unit: kind === "quantitative" ? unit.trim() || "un" : undefined,
        icon,
        isWater: editingHabit?.isWater,
        hidden: editingHabit?.hidden,
      },
      editingHabit?.id
    );
    onClose();
  };

  return (
    <form id={formId} onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="habit-form-name"
          className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Nome do hábito
        </label>
        <input
          id="habit-form-name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Meditação, Inglês, Alongamento..."
          className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
          Tipo de registro
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: "boolean", label: "Simples (Check)" },
              { id: "quantitative", label: "Quantitativo" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setKind(opt.id)}
              className={`rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer ${
                kind === opt.id
                  ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                  : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-primary)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {kind === "quantitative" && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="habit-form-target"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Meta diária
            </label>
            <input
              id="habit-form-target"
              type="number"
              min={1}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="30"
              className="cl-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="habit-form-unit"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Unidade
            </label>
            <input
              id="habit-form-unit"
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="ml, min, pág, km"
              className="cl-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
        </div>
      )}

      <div>
        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
          Ícone
        </label>
        <div className="grid grid-cols-4 gap-2">
          {ICON_OPTIONS.map((opt) => {
            const Icon = HABIT_ICON_MAP[opt.id];
            const active = icon === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setIcon(opt.id)}
                className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[11px] cursor-pointer ${
                  active
                    ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)] font-semibold"
                    : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </form>
  );
}

export function HabitsModule() {
  const { user, authAvatarUrl } = useAuth();
  const {
    state,
    todayKey,
    currentDate,
    streakStats,
    isCollaborativeSpace,
    isReadOnly,
    activeTeam,
    activityActors,
    actorDailyCounts,
    addHabit,
    updateHabit,
    toggleHabitHidden,
    deleteHabit,
    toggleBooleanHabit,
    setHabitValue,
    addHabitValue,
  } = useCreativeLife();
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<HabitDefinition | null>(
    null
  );
  const [showHiddenDrawer, setShowHiddenDrawer] = useState(false);
  const [customIncrements, setCustomIncrements] = useState<
    Record<string, string>
  >({});
  const [selectedHeatmapActorId, setSelectedHeatmapActorId] =
    useState<string>("all");

  const [hoveredCell, setHoveredCell] = useState<{
    formattedDate: string;
    pct: number;
    completed: number;
    total: number;
    actionCount?: number;
    actorLabel?: string;
  } | null>(null);

  const currentUserId = user?.id ?? null;

  const heatmapActorOptions = useMemo(() => {
    if (!isCollaborativeSpace) return [];
    const seen = new Set<string>();
    const options: {
      id: string;
      label: string;
      fullName: string;
      avatarUrl?: string | null;
    }[] = [{ id: "all", label: "Todos", fullName: "Todos" }];

    if (currentUserId) {
      seen.add(currentUserId);
      const selfParticipant = activeTeam?.participants.find(
        (p) => p.id === currentUserId
      );
      options.push({
        id: currentUserId,
        label: "Você",
        fullName: selfParticipant?.name || "Você",
        avatarUrl: selfParticipant?.avatarUrl ?? authAvatarUrl ?? null,
      });
    }

    for (const participant of activeTeam?.participants ?? []) {
      if (participant.id && !seen.has(participant.id)) {
        seen.add(participant.id);
        options.push({
          id: participant.id,
          label: participant.name || "Colaborador",
          fullName: participant.name || "Colaborador",
          avatarUrl: participant.avatarUrl ?? null,
        });
      }
    }

    for (const actor of activityActors) {
      if (actor.id && !seen.has(actor.id)) {
        seen.add(actor.id);
        options.push({
          id: actor.id,
          label: actor.name || "Colaborador",
          fullName: actor.name || "Colaborador",
          avatarUrl: actor.avatarUrl ?? null,
        });
      }
    }

    return options;
  }, [
    isCollaborativeSpace,
    currentUserId,
    activeTeam,
    activityActors,
    authAvatarUrl,
  ]);

  const effectiveHeatmapActorId = useMemo(() => {
    if (!isCollaborativeSpace || selectedHeatmapActorId === "all") return "all";
    return heatmapActorOptions.some((o) => o.id === selectedHeatmapActorId)
      ? selectedHeatmapActorId
      : "all";
  }, [isCollaborativeSpace, selectedHeatmapActorId, heatmapActorOptions]);

  const selectedHeatmapActorLabel = useMemo(() => {
    const found = heatmapActorOptions.find(
      (o) => o.id === effectiveHeatmapActorId
    );
    return found?.label ?? "Colaborador";
  }, [heatmapActorOptions, effectiveHeatmapActorId]);

  const visibleHabits = useMemo(
    () => state.habits.filter((h) => !h.hidden),
    [state.habits]
  );

  const visibleBooleanHabits = useMemo(
    () => visibleHabits.filter((h) => h.kind === "boolean"),
    [visibleHabits]
  );

  const visibleQuantitativeHabits = useMemo(
    () => visibleHabits.filter((h) => h.kind === "quantitative"),
    [visibleHabits]
  );

  const hiddenHabits = useMemo(
    () => state.habits.filter((h) => Boolean(h.hidden)),
    [state.habits]
  );

  const weekDays = useMemo(
    () => (currentDate ? getWeekDays(currentDate) : []),
    [currentDate]
  );

  const heatmapData = useMemo(
    () =>
      currentDate
        ? getFullYearHeatmapData(currentDate)
        : { weeks: [], monthMarkers: [] },
    [currentDate]
  );

  const monthMarkerByCol = useMemo(() => {
    const map = new Map<number, string>();
    for (const marker of heatmapData.monthMarkers) {
      map.set(marker.colIndex, marker.label);
    }
    return map;
  }, [heatmapData.monthMarkers]);

  const actorHeatmapStats = useMemo(() => {
    if (effectiveHeatmapActorId === "all") return null;
    const dailyMap = actorDailyCounts[effectiveHeatmapActorId] ?? {};
    const orderedPastCells = heatmapData.weeks
      .flat()
      .filter((c) => !c.isFuture)
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

    let bestStreak = 0;
    let run = 0;
    let activeDays = 0;

    for (const cell of orderedPastCells) {
      const count = dailyMap[cell.dateKey] ?? 0;
      if (count > 0) {
        activeDays += 1;
        run += 1;
        if (run > bestStreak) bestStreak = run;
      } else {
        run = 0;
      }
    }

    let currentStreak = 0;
    for (let i = orderedPastCells.length - 1; i >= 0; i -= 1) {
      const cell = orderedPastCells[i];
      const count = dailyMap[cell.dateKey] ?? 0;
      if (count > 0) {
        currentStreak += 1;
      } else if (i === orderedPastCells.length - 1) {
        // Allow active streak if today hasn't logged actions yet
        continue;
      } else {
        break;
      }
    }

    return { currentStreak, bestStreak, activeDays };
  }, [effectiveHeatmapActorId, actorDailyCounts, heatmapData.weeks]);

  const completedTodayCount = countCompletedHabits(
    todayKey,
    visibleHabits,
    state.habitLogs
  );

  const handleSaveHabit = (
    payload: Omit<HabitDefinition, "id">,
    editingId?: string
  ) => {
    if (editingId) {
      updateHabit(editingId, payload);
    } else {
      addHabit(payload);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[var(--accent-purple-text)]">
            Rotina & consistência
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Hábitos diários
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)] tabular-nums">
            {completedTodayCount} de {visibleHabits.length} concluídos hoje.
          </p>
        </div>

        {!isReadOnly && (
          <div className="flex flex-wrap items-center gap-2">
            {hiddenHabits.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHiddenDrawer((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-3.5 py-2 font-display text-xs font-semibold text-[var(--accent-purple-text)] cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Ocultos ({hiddenHabits.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setEditingHabit(null);
                setHabitModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-full bg-[#B8FF00] px-5 py-2.5 font-display text-xs font-bold text-[#09090B] transition-transform hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Novo hábito</span>
            </button>
          </div>
        )}
      </section>

      {/* Hidden habits restore bar */}
      {showHiddenDrawer && hiddenHabits.length > 0 && (
        <GlassCard padding="sm">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <p className="font-display text-xs font-bold text-[var(--text-primary)]">
              Hábitos ocultos
            </p>
            <button
              type="button"
              onClick={() => setShowHiddenDrawer(false)}
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Fechar
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {hiddenHabits.map((h) => (
              <div
                key={h.id}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <span>{h.name}</span>
                <button
                  type="button"
                  onClick={() => toggleHabitHidden(h.id)}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--accent-lime-text)] hover:underline cursor-pointer"
                >
                  <Eye className="h-3 w-3" />
                  <span>Restaurar</span>
                </button>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      {/* Separated Uniform Habit Groups (zero vertical stretching of simple cards) */}
      <section aria-label="Check-in diário de hábitos" className="space-y-4">
        {visibleHabits.length === 0 ? (
          <GlassCard padding="lg" className="text-center">
            <Sparkles className="mx-auto h-6 w-6 text-[var(--accent-lime-text)]" />
            <p className="mt-2.5 text-sm font-medium text-[var(--text-primary)]">
              Nenhum hábito visível no momento.
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Crie um novo hábito ou restaure algum hábito oculto acima.
            </p>
          </GlassCard>
        ) : (
          <>
            {/* Group 1: Simple Boolean Habits (symmetric 2x2 desktop block, generous p-4 padding) */}
            {visibleBooleanHabits.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleBooleanHabits.map((habit) => {
                  const Icon = HABIT_ICON_MAP[habit.icon] ?? Sparkles;
                  const currentVal = state.habitLogs[todayKey]?.[habit.id] ?? 0;
                  const done = isHabitCompleted(habit, currentVal);

                  return (
                    <GlassCard
                      key={habit.id}
                      padding="none"
                      className={`h-full p-4 ${
                        done
                          ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)]"
                          : ""
                      }`}
                    >
                      <div className="h-full w-full flex items-center justify-between gap-3">
                        <motion.button
                          type="button"
                          disabled={isReadOnly}
                          whileTap={isReadOnly ? undefined : { scale: 0.97 }}
                          onClick={() => toggleBooleanHabit(habit.id, todayKey)}
                          aria-pressed={done}
                          className={`min-w-0 flex-1 flex items-center gap-3 text-left ${
                            isReadOnly ? "cursor-default" : "cursor-pointer"
                          }`}
                        >
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all ${
                              done
                                ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                                : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--accent-lime-text)]"
                            }`}
                          >
                            {done ? (
                              <Check className="h-5 w-5 stroke-[3]" />
                            ) : (
                              <Icon className="h-5 w-5" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
                              {habit.name}
                            </p>
                            <p
                              className={`text-xs truncate ${
                                done
                                  ? "text-[var(--accent-lime-text)] font-semibold"
                                  : "text-[var(--text-secondary)]"
                              }`}
                            >
                              {done ? "Feito hoje" : "Pendente hoje"}
                            </p>
                          </div>
                        </motion.button>

                        {!isReadOnly && (
                          <div className="shrink-0 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingHabit(habit);
                                setHabitModalOpen(true);
                              }}
                              aria-label={`Editar hábito ${habit.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleHabitHidden(habit.id)}
                              aria-label={`Ocultar hábito ${habit.name}`}
                              title="Ocultar hábito"
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <EyeOff className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteHabit(habit.id)}
                              aria-label={`Remover hábito ${habit.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </GlassCard>
                  );
                })}
              </div>
            )}

            {/* Group 2: Quantitative Habits (compact dedicated strip, full-width horizontal when single) */}
            {visibleQuantitativeHabits.length > 0 && (
              <div
                className={
                  visibleQuantitativeHabits.length === 1
                    ? "grid grid-cols-1 gap-3"
                    : "grid grid-cols-1 md:grid-cols-2 gap-3"
                }
              >
                {visibleQuantitativeHabits.map((habit) => {
                  const Icon = HABIT_ICON_MAP[habit.icon] ?? Droplets;
                  const currentVal = state.habitLogs[todayKey]?.[habit.id] ?? 0;
                  const done = isHabitCompleted(habit, currentVal);
                  const pct = Math.min(
                    100,
                    Math.round(
                      (currentVal / Math.max(1, habit.dailyTarget)) * 100
                    )
                  );
                  const stepSmall =
                    habit.isWater || habit.unit === "ml"
                      ? 250
                      : Math.max(1, Math.round(habit.dailyTarget / 6));
                  const stepLarge =
                    habit.isWater || habit.unit === "ml"
                      ? 500
                      : Math.max(2, Math.round(habit.dailyTarget / 3));
                  const unitSuffix = habit.unit ?? "";
                  const isSingle = visibleQuantitativeHabits.length === 1;

                  return (
                    <GlassCard
                      key={habit.id}
                      padding="sm"
                      className={
                        done
                          ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)]"
                          : ""
                      }
                    >
                      <div
                        className={`flex flex-col gap-3 ${
                          isSingle ? "lg:flex-row lg:items-center lg:gap-5" : ""
                        }`}
                      >
                        {/* Left: Icon + Title + Progress */}
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <motion.button
                              type="button"
                              disabled={isReadOnly}
                              whileTap={isReadOnly ? undefined : { scale: 0.98 }}
                              onClick={() =>
                                setHabitValue(
                                  habit.id,
                                  todayKey,
                                  done ? 0 : habit.dailyTarget
                                )
                              }
                              aria-pressed={done}
                              className={`flex-1 min-w-0 flex items-center gap-3 text-left ${
                                isReadOnly ? "cursor-default" : "cursor-pointer"
                              }`}
                            >
                              <span
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all ${
                                  done
                                    ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                                    : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--accent-lime-text)]"
                                }`}
                              >
                                {done ? (
                                  <Check className="h-4 w-4 stroke-[3]" />
                                ) : (
                                  <Icon className="h-4 w-4" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <p className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
                                  {habit.name}
                                </p>
                                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                                  {formatQuantitativeValue(habit, currentVal)}
                                </p>
                              </div>
                            </motion.button>

                            <div className="flex items-center gap-1 shrink-0">
                              <span className="font-display text-xs font-bold text-[var(--accent-lime-text)] tabular-nums mr-1">
                                {pct}%
                              </span>
                              {!isReadOnly && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingHabit(habit);
                                      setHabitModalOpen(true);
                                    }}
                                    aria-label={`Editar hábito ${habit.name}`}
                                    className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleHabitHidden(habit.id)}
                                    aria-label={`Ocultar hábito ${habit.name}`}
                                    title="Ocultar hábito"
                                    className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                                  >
                                    <EyeOff className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteHabit(habit.id)}
                                    aria-label={`Remover hábito ${habit.name}`}
                                    className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
                            <motion.div
                              className="h-full rounded-full bg-[var(--accent-lime-fill)]"
                              initial={false}
                              animate={{ width: `${pct}%` }}
                              transition={{
                                type: "spring",
                                stiffness: 220,
                                damping: 24,
                              }}
                            />
                          </div>
                        </div>

                        {/* Right: Compact Inline Controls */}
                        {!isReadOnly && (
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.94 }}
                              onClick={() =>
                                addHabitValue(habit.id, todayKey, -stepSmall)
                              }
                              aria-label={`Reduzir ${stepSmall}${unitSuffix} em ${habit.name}`}
                              className="inline-flex h-8 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] tabular-nums cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </motion.button>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.94 }}
                              onClick={() =>
                                addHabitValue(habit.id, todayKey, stepSmall)
                              }
                              className="h-8 rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 font-display text-xs font-bold text-[var(--text-primary)] hover:border-[var(--accent-lime-border)] tabular-nums cursor-pointer"
                            >
                              +{stepSmall}
                              {unitSuffix}
                            </motion.button>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.94 }}
                              onClick={() =>
                                addHabitValue(habit.id, todayKey, stepLarge)
                              }
                              className="h-8 rounded-full bg-[#B8FF00] px-3 font-display text-xs font-bold text-[#09090B] tabular-nums cursor-pointer"
                            >
                              +{stepLarge}
                              {unitSuffix}
                            </motion.button>

                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const raw = (
                                  customIncrements[habit.id] ?? ""
                                ).trim();
                                const delta = Number(raw);
                                if (!raw || !Number.isFinite(delta) || delta <= 0)
                                  return;
                                addHabitValue(habit.id, todayKey, delta);
                                setCustomIncrements((prev) => ({
                                  ...prev,
                                  [habit.id]: "",
                                }));
                              }}
                              className="flex items-center gap-1"
                            >
                              <input
                                type="number"
                                min={1}
                                value={customIncrements[habit.id] ?? ""}
                                onChange={(e) =>
                                  setCustomIncrements((prev) => ({
                                    ...prev,
                                    [habit.id]: e.target.value,
                                  }))
                                }
                                placeholder={`+${unitSuffix || "un"}`}
                                aria-label={`Adicionar quantidade personalizada para ${habit.name}`}
                                className="cl-input w-20 h-8 rounded-full px-2.5 text-[11px] tabular-nums"
                              />
                              <button
                                type="submit"
                                aria-label={`Somar quantidade personalizada em ${habit.name}`}
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--accent-lime-text)] hover:bg-[#B8FF00] hover:text-[#09090B] transition-colors cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                              </button>
                            </form>
                          </div>
                        )}
                      </div>
                    </GlassCard>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      {/* Clickable Weekly Matrix (Seg..Dom) */}
      <GlassCard padding="md">
        <div className="mb-4">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Grade semanal clicável
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {isReadOnly
              ? "Histórico da semana em modo somente leitura."
              : "Toque em qualquer dia até hoje para ajustar seu histórico da semana."}
          </p>
        </div>

        <div className="overflow-x-auto -mx-2 px-2">
          <div className="min-w-[520px]">
            <div className="grid grid-cols-[minmax(150px,1.5fr)_repeat(7,minmax(44px,1fr))] items-center gap-2 pb-2 border-b border-[var(--border-glass)]">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Hábito
              </span>
              {weekDays.map((day) => (
                <div
                  key={day.dateKey}
                  className={`text-center rounded-lg py-1 ${
                    day.isToday
                      ? "bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <p className="text-[11px] font-semibold leading-none">
                    {day.shortLabel}
                  </p>
                  <p className="mt-1 text-[11px] tabular-nums leading-none">
                    {day.dayNumber}
                  </p>
                </div>
              ))}
            </div>

            <div className="divide-y divide-[var(--border-glass)]">
              {visibleHabits.map((habit) => (
                <div
                  key={habit.id}
                  className="grid grid-cols-[minmax(150px,1.5fr)_repeat(7,minmax(44px,1fr))] items-center gap-2 py-2.5"
                >
                  <div className="min-w-0 pr-2">
                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {habit.name}
                    </p>
                  </div>

                  {weekDays.map((day) => {
                    const val = state.habitLogs[day.dateKey]?.[habit.id] ?? 0;
                    const done = isHabitCompleted(habit, val);
                    const partial =
                      !done && habit.kind === "quantitative" && val > 0;

                    return (
                      <div key={day.dateKey} className="flex justify-center">
                        <motion.button
                          type="button"
                          disabled={day.isFuture || isReadOnly}
                          whileTap={
                            day.isFuture || isReadOnly
                              ? undefined
                              : { scale: 0.9 }
                          }
                          onClick={() => {
                            if (isReadOnly) return;
                            if (habit.kind === "boolean") {
                              toggleBooleanHabit(habit.id, day.dateKey);
                            } else {
                              setHabitValue(
                                habit.id,
                                day.dateKey,
                                done ? 0 : habit.dailyTarget
                              );
                            }
                          }}
                          aria-label={`${habit.name} em ${day.shortLabel} ${day.dayNumber}${day.isFuture ? " (dia futuro)" : ""}`}
                          aria-pressed={done}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all ${
                            day.isFuture
                              ? "border-[var(--border-glass)] bg-transparent opacity-30 cursor-not-allowed"
                              : done
                                ? `border-[#B8FF00] bg-[#B8FF00] text-[#09090B] ${isReadOnly ? "cursor-default" : "cursor-pointer"}`
                                : partial
                                  ? `border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)] ${isReadOnly ? "cursor-default" : "cursor-pointer"}`
                                  : day.isToday
                                    ? `border-[var(--border-strong)] bg-[var(--surface-subtle)] ${isReadOnly ? "cursor-default" : "hover:border-[var(--accent-lime-border)] cursor-pointer"}`
                                    : `border-[var(--border-glass)] bg-[var(--surface-subtle)] ${isReadOnly ? "cursor-default" : "hover:border-[var(--border-strong)] cursor-pointer"}`
                          }`}
                        >
                          {done ? (
                            <Check className="h-4 w-4 stroke-[3]" />
                          ) : partial ? (
                            <span className="h-2 w-2 rounded-full bg-[var(--accent-lime-fill)]" />
                          ) : null}
                        </motion.button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Consistency Heatmap (Full Year: 53 Weeks / 365 Days, 100% fluid desktop width) + Streak Stats */}
      <GlassCard padding="md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div className="space-y-2.5">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Mapa de Consistência
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {effectiveHeatmapActorId === "all"
                  ? "Últimos 12 meses (365 dias) de execução diária em intensidade lime."
                  : `Produtividade de ${selectedHeatmapActorLabel} nos últimos 365 dias neste espaço.`}
              </p>
            </div>

            {/* Collaborator Productivity Filter (ONLY when isCollaborativeSpace === true) */}
            {isCollaborativeSpace && heatmapActorOptions.length > 1 && (
              <div
                role="group"
                aria-label="Filtrar mapa de consistência por colaborador"
                className="flex flex-wrap items-center gap-1.5"
              >
                {heatmapActorOptions.map((opt) => {
                  const isActive = effectiveHeatmapActorId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        setSelectedHeatmapActorId(opt.id);
                        setHoveredCell(null);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full border ${
                        opt.id === "all" ? "px-3 py-1" : "pl-1 pr-2.5 py-0.5"
                      } font-display text-[11px] font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                          : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {opt.id !== "all" && (
                        <UserAvatar
                          name={opt.fullName}
                          avatarUrl={opt.avatarUrl}
                          size="2xs"
                        />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 py-2 min-w-0">
              <div className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <Flame className="h-3.5 w-3.5 text-[var(--accent-lime-text)] shrink-0" />
                <span className="truncate">Sequência</span>
              </div>
              <p className="mt-1 font-display text-base font-bold text-[var(--text-primary)] tabular-nums">
                {actorHeatmapStats
                  ? actorHeatmapStats.currentStreak
                  : streakStats.currentStreak}
                d
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 py-2 min-w-0">
              <div className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <Trophy className="h-3.5 w-3.5 text-[var(--accent-purple-text)] shrink-0" />
                <span className="truncate">Recorde</span>
              </div>
              <p className="mt-1 font-display text-base font-bold text-[var(--text-primary)] tabular-nums">
                {actorHeatmapStats
                  ? actorHeatmapStats.bestStreak
                  : streakStats.bestStreak}
                d
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 py-2 min-w-0">
              <div className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <Activity className="h-3.5 w-3.5 text-[var(--accent-lime-text)] shrink-0" />
                <span className="truncate">
                  {actorHeatmapStats ? "Dias ativos" : "Média anual"}
                </span>
              </div>
              <p className="mt-1 font-display text-base font-bold text-[var(--accent-lime-text)] tabular-nums">
                {actorHeatmapStats
                  ? `${actorHeatmapStats.activeDays}d`
                  : `${streakStats.averageYear}%`}
              </p>
            </div>
          </div>
        </div>

        {/* Full-Year 53-Week Heatmap Matrix (tablet/mobile horizontal scroll, zero desktop scrollbar or right-edge clipping at lg+) */}
        <div className="max-lg:overflow-x-auto max-lg:pb-1 lg:overflow-visible">
          <div className="w-full max-lg:min-w-[740px] lg:min-w-0 space-y-1.5">
            {/* Discreet Month Labels Row aligned with starting week columns */}
            <div className="grid grid-cols-[26px_minmax(0,1fr)] gap-2 items-end">
              <span aria-hidden="true" />
              <div
                className="min-w-0 w-full grid gap-[3px] text-[10px] font-medium text-[var(--text-muted)] select-none"
                style={{ gridTemplateColumns: "repeat(53, minmax(0, 1fr))" }}
              >
                {heatmapData.weeks.map((_, colIndex) => {
                  const monthLabel = monthMarkerByCol.get(colIndex);
                  return (
                    <span
                      key={colIndex}
                      className="min-w-0 overflow-visible whitespace-nowrap leading-none"
                    >
                      {monthLabel ?? ""}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* 53 Weeks x 7 Days Matrix */}
            <div className="grid grid-cols-[26px_minmax(0,1fr)] gap-2 items-stretch">
              <div className="grid grid-rows-7 gap-[3px] text-[10px] font-medium text-[var(--text-secondary)] select-none">
                <span className="flex items-center leading-none">Seg</span>
                <span className="flex items-center leading-none opacity-0">
                  Ter
                </span>
                <span className="flex items-center leading-none">Qua</span>
                <span className="flex items-center leading-none opacity-0">
                  Qui
                </span>
                <span className="flex items-center leading-none">Sex</span>
                <span className="flex items-center leading-none opacity-0">
                  Sáb
                </span>
                <span className="flex items-center leading-none">Dom</span>
              </div>

              <div
                className="min-w-0 w-full grid gap-[3px]"
                style={{ gridTemplateColumns: "repeat(53, minmax(0, 1fr))" }}
              >
                {heatmapData.weeks.map((weekCol, colIndex) => (
                  <div
                    key={colIndex}
                    className="min-w-0 grid grid-rows-7 gap-[3px]"
                  >
                    {weekCol.map((cell) => {
                      const isActorMode = effectiveHeatmapActorId !== "all";
                      const actionCount =
                        !cell.isFuture && isActorMode
                          ? (actorDailyCounts[effectiveHeatmapActorId]?.[
                              cell.dateKey
                            ] ?? 0)
                          : 0;
                      const rate = cell.isFuture
                        ? 0
                        : isActorMode
                          ? mapActionCountToIntensity(actionCount)
                          : computeHabitCompletionRate(
                              cell.dateKey,
                              visibleHabits,
                              state.habitLogs
                            );
                      const completed =
                        cell.isFuture || isActorMode
                          ? 0
                          : countCompletedHabits(
                              cell.dateKey,
                              visibleHabits,
                              state.habitLogs
                            );
                      const pct = Math.round(rate * 100);
                      const ariaText = isActorMode
                        ? `${cell.formattedDate}: ${actionCount} ${actionCount === 1 ? "ação registrada" : "ações registradas"} (${selectedHeatmapActorLabel})`
                        : `${cell.formattedDate}: ${pct}% (${completed} de ${visibleHabits.length} hábitos)`;

                      return (
                        <button
                          key={cell.dateKey}
                          type="button"
                          disabled={cell.isFuture}
                          onMouseEnter={() =>
                            setHoveredCell({
                              formattedDate: cell.formattedDate,
                              pct,
                              completed,
                              total: visibleHabits.length,
                              actionCount: isActorMode
                                ? actionCount
                                : undefined,
                              actorLabel: isActorMode
                                ? selectedHeatmapActorLabel
                                : undefined,
                            })
                          }
                          onFocus={() =>
                            setHoveredCell({
                              formattedDate: cell.formattedDate,
                              pct,
                              completed,
                              total: visibleHabits.length,
                              actionCount: isActorMode
                                ? actionCount
                                : undefined,
                              actorLabel: isActorMode
                                ? selectedHeatmapActorLabel
                                : undefined,
                            })
                          }
                          onMouseLeave={() => setHoveredCell(null)}
                          aria-label={ariaText}
                          className={`w-full aspect-square rounded-[2px] border transition-transform hover:scale-125 focus-visible:scale-125 ${
                            cell.isToday
                              ? "ring-1 ring-inset ring-[var(--text-primary)]"
                              : ""
                          } ${getHeatmapCellStyle(rate, cell.isFuture, isLight)}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Tooltip Bar + Dual-theme Legend */}
        <div className="mt-4 pt-3 border-t border-[var(--border-glass)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="text-[var(--text-secondary)] min-h-[18px]">
            {hoveredCell ? (
              hoveredCell.actionCount !== undefined ? (
                <span className="text-[var(--text-primary)] tabular-nums">
                  <strong className="font-semibold text-[var(--accent-lime-text)]">
                    {hoveredCell.formattedDate}:
                  </strong>{" "}
                  {hoveredCell.actionCount}{" "}
                  {hoveredCell.actionCount === 1
                    ? "ação registrada"
                    : "ações registradas"}{" "}
                  ({hoveredCell.actorLabel})
                </span>
              ) : (
                <span className="text-[var(--text-primary)] tabular-nums">
                  <strong className="font-semibold text-[var(--accent-lime-text)]">
                    {hoveredCell.formattedDate}:
                  </strong>{" "}
                  {hoveredCell.pct}% ({hoveredCell.completed}/
                  {hoveredCell.total} hábitos)
                </span>
              )
            ) : (
              <span>
                Passe o cursor ou toque em um quadrado para ver os detalhes do
                dia.
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
            <span>Menos</span>
            {[0, 0.2, 0.45, 0.7, 1].map((lvl) => (
              <span
                key={lvl}
                className={`h-3.5 w-3.5 rounded-[4px] border ${getHeatmapCellStyle(
                  lvl,
                  false,
                  isLight
                )}`}
              />
            ))}
            <span>Mais</span>
          </div>
        </div>
      </GlassCard>

      {/* Create / Edit Habit Modal */}
      <GlassModal
        open={habitModalOpen}
        onClose={() => setHabitModalOpen(false)}
        title={editingHabit ? "Editar hábito" : "Criar novo hábito"}
        description="Configure nome, tipo de registro, meta diária e ícone."
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setHabitModalOpen(false)}
              className="rounded-full border border-[var(--border-strong)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="habit-editor-form"
              className="rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-5 py-2 font-display text-xs font-bold text-[#09090B] transition-colors cursor-pointer"
            >
              {editingHabit ? "Salvar hábito" : "Criar hábito"}
            </button>
          </div>
        }
      >
        {habitModalOpen && (
          <HabitFormContent
            key={editingHabit?.id ?? "new-habit"}
            formId="habit-editor-form"
            editingHabit={editingHabit}
            onClose={() => setHabitModalOpen(false)}
            onSave={handleSaveHabit}
          />
        )}
      </GlassModal>
    </div>
  );
}
