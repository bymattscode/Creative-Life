"use client";

import React, { useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Droplets,
  Flame,
  ListTodo,
  Plus,
  Target,
} from "lucide-react";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import {
  countCompletedHabits,
  doesTaskOccurOnDate,
  formatPtBrDate,
  getGreeting,
  getWeekDays,
  isHabitCompleted,
  isTaskCompletedOnDate,
  toDateKey,
} from "@/lib/date-utils";
import {
  GOAL_AREA_LABELS,
  GOAL_CATEGORY_COLOR_CLASSES,
  TASK_TAG_COLOR_CLASSES,
} from "@/lib/storage";
import { GlassCard } from "@/components/ui/GlassCard";

export function OverviewModule() {
  const {
    state,
    isSandbox,
    isReadOnly,
    currentDate,
    todayKey,
    streakStats,
    activeWaterHabit,
    setActiveModule,
    setIsSettingsOpen,
    addTask,
    toggleTask,
    toggleBooleanHabit,
    setHabitValue,
    getWaterTodayMl,
    addWaterMl,
  } = useCreativeLife();

  const [quickTaskTitle, setQuickTaskTitle] = useState("");
  const quickInputRef = useRef<HTMLInputElement>(null);

  const effectiveTodayKey =
    todayKey === "2026-01-01" && currentDate ? toDateKey(currentDate) : todayKey;

  const userName = state.profile.name.trim() || "Creativo";
  const greeting = currentDate ? getGreeting(currentDate.getHours()) : "Olá";
  const formattedDate = currentDate ? formatPtBrDate(currentDate) : "";

  const categoryMap = useMemo(() => {
    const map = new Map(state.taskCategories.map((c) => [c.id, c]));
    return map;
  }, [state.taskCategories]);

  const goalCategoryMap = useMemo(() => {
    return new Map(state.goalCategories.map((c) => [c.id, c]));
  }, [state.goalCategories]);

  const todayTasks = useMemo(
    () =>
      state.tasks
        .filter((t) => doesTaskOccurOnDate(t, effectiveTodayKey))
        .sort((a, b) => {
          const aDone = isTaskCompletedOnDate(a, effectiveTodayKey);
          const bDone = isTaskCompletedOnDate(b, effectiveTodayKey);
          if (aDone !== bDone) return aDone ? 1 : -1;
          const aHasTime = Boolean(a.time?.trim());
          const bHasTime = Boolean(b.time?.trim());
          if (aHasTime !== bHasTime) {
            return aHasTime ? 1 : -1;
          }
          if (aHasTime && bHasTime) {
            return (a.time ?? "").localeCompare(b.time ?? "");
          }
          return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
        }),
    [state.tasks, effectiveTodayKey]
  );

  const completedTasksCount = todayTasks.filter((t) =>
    isTaskCompletedOnDate(t, effectiveTodayKey)
  ).length;
  const tasksPct =
    todayTasks.length > 0
      ? Math.round((completedTasksCount / todayTasks.length) * 100)
      : 0;

  const waterMl = getWaterTodayMl(todayKey);
  const waterGoalMl = Math.max(
    500,
    activeWaterHabit?.dailyTarget ?? state.profile.waterGoalMl
  );
  const waterPct = Math.min(100, Math.round((waterMl / waterGoalMl) * 100));

  const visibleHabits = useMemo(
    () => state.habits.filter((h) => !h.hidden),
    [state.habits]
  );

  const goalsAverage = useMemo(() => {
    if (state.goals.length === 0) return 0;
    const sum = state.goals.reduce((acc, g) => acc + g.progress, 0);
    return Math.round(sum / state.goals.length);
  }, [state.goals]);

  const completedHabitsToday = countCompletedHabits(
    todayKey,
    visibleHabits,
    state.habitLogs
  );
  const habitsPct =
    visibleHabits.length > 0
      ? Math.round((completedHabitsToday / visibleHabits.length) * 100)
      : 0;

  const weekDays = useMemo(
    () => (currentDate ? getWeekDays(currentDate) : []),
    [currentDate]
  );

  const featuredGoals = useMemo(() => state.goals.slice(0, 3), [state.goals]);

  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const clean = quickTaskTitle.trim();
    if (!clean) {
      quickInputRef.current?.focus();
      return;
    }
    const targetDateKey =
      effectiveTodayKey === "2026-01-01"
        ? toDateKey(new Date())
        : effectiveTodayKey;
    addTask({
      title: clean,
      dateKey: targetDateKey,
      category: state.taskCategories[0]?.id ?? "foco",
    });
    setQuickTaskTitle("");
  };

  const handleWeeklyHabitCellClick = (
    habitId: string,
    dateKey: string,
    kind: "boolean" | "quantitative",
    dailyTarget: number,
    currentlyDone: boolean
  ) => {
    if (kind === "boolean") {
      toggleBooleanHabit(habitId, dateKey);
    } else {
      setHabitValue(habitId, dateKey, currentlyDone ? 0 : dailyTarget);
    }
  };

  return (
    <div className="space-y-6">
      {/* Dynamic Hero Greeting */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[var(--text-secondary)] capitalize">
            {formattedDate}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            {greeting},{" "}
            <span className="text-[var(--accent-lime-text)]">{userName}</span>
          </h1>
        </div>

        <div className="inline-flex items-center self-start sm:self-auto gap-2.5 rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-4 py-2">
          <Flame className="h-4 w-4 text-[var(--accent-lime-text)] shrink-0" />
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-sm font-bold text-[var(--text-primary)] tabular-nums">
              {streakStats.currentStreak}{" "}
              {streakStats.currentStreak === 1 ? "dia" : "dias"}
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              de sequência
            </span>
          </div>
        </div>
      </section>

      {/* 4 Glass KPI Cards */}
      <section
        aria-label="Indicadores do dia"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {/* KPI 1: Tarefas de hoje */}
        <GlassCard padding="sm" className="flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Tarefas de hoje
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-purple-soft)] border border-[var(--accent-purple-border)] text-[var(--accent-purple-text)]">
              <ListTodo className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2">
            <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums">
              {completedTasksCount}
              <span className="text-base font-medium text-[var(--text-secondary)]">
                /{todayTasks.length}
              </span>
            </p>
            <span className="text-xs font-semibold text-[var(--accent-lime-text)] tabular-nums">
              {tasksPct}%
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
            <motion.div
              className="h-full rounded-full bg-[var(--accent-lime-fill)]"
              initial={false}
              animate={{ width: `${tasksPct}%` }}
              transition={{ type: "spring", stiffness: 220, damping: 26 }}
            />
          </div>
        </GlassCard>

        {/* KPI 2: Água hoje (graceful fallback if water habit was hidden/removed) */}
        <GlassCard padding="sm" className="flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Água hoje
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--accent-lime-text)]">
              <Droplets className="h-4 w-4" />
            </span>
          </div>

          {activeWaterHabit ? (
            <>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                  {(waterMl / 1000).toFixed(2)}L
                  <span className="ml-1 text-xs font-medium text-[var(--text-secondary)]">
                    / {(waterGoalMl / 1000).toFixed(1)}L
                  </span>
                </p>
                <span className="text-xs font-semibold text-[var(--accent-lime-text)] tabular-nums">
                  {waterPct}%
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
                <motion.div
                  className="h-full rounded-full bg-[var(--accent-lime-fill)]"
                  initial={false}
                  animate={{ width: `${waterPct}%` }}
                  transition={{ type: "spring", stiffness: 220, damping: 24 }}
                />
              </div>
              <div className="mt-3 flex items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => addWaterMl(250)}
                  className="flex-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2.5 py-1.5 font-display text-xs font-semibold text-[var(--text-primary)] tabular-nums transition-colors hover:border-[var(--accent-lime-border)] hover:bg-[var(--accent-lime-soft)] cursor-pointer"
                >
                  +250ml
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => addWaterMl(500)}
                  className="flex-1 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-2.5 py-1.5 font-display text-xs font-bold text-[#09090B] tabular-nums transition-colors cursor-pointer"
                >
                  +500ml
                </motion.button>
              </div>
            </>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-xs text-[var(--text-secondary)]">
                O hábito de água está oculto ou removido.
              </p>
              <button
                type="button"
                onClick={() =>
                  isSandbox
                    ? setActiveModule("habits")
                    : setIsSettingsOpen(true)
                }
                className="self-start rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lime-border)] cursor-pointer"
              >
                Gerenciar hábitos
              </button>
            </div>
          )}
        </GlassCard>

        {/* KPI 3: Metas 2027 */}
        <GlassCard padding="sm" className="flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Metas 2027
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-purple-soft)] border border-[var(--accent-purple-border)] text-[var(--accent-purple-text)]">
              <Target className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2">
            <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums">
              {goalsAverage}%
            </p>
            <span className="text-xs text-[var(--text-secondary)] tabular-nums">
              {state.goals.length}{" "}
              {state.goals.length === 1 ? "meta ativa" : "metas ativas"}
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[var(--accent-lime-fill)]"
              initial={false}
              animate={{ width: `${goalsAverage}%` }}
              transition={{ type: "spring", stiffness: 220, damping: 26 }}
            />
          </div>
        </GlassCard>

        {/* KPI 4: Hábitos de hoje */}
        <GlassCard padding="sm" className="flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Hábitos de hoje
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--accent-lime-text)]">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2">
            <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums">
              {completedHabitsToday}
              <span className="text-base font-medium text-[var(--text-secondary)]">
                /{visibleHabits.length}
              </span>
            </p>
            <span className="text-xs font-semibold text-[var(--accent-lime-text)] tabular-nums">
              {habitsPct}%
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
            <motion.div
              className="h-full rounded-full bg-[var(--accent-lime-fill)]"
              initial={false}
              animate={{ width: `${habitsPct}%` }}
              transition={{ type: "spring", stiffness: 220, damping: 26 }}
            />
          </div>
        </GlassCard>
      </section>

      {/* Main Summary Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Tarefas de hoje */}
        <GlassCard className="lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Tarefas de hoje
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Marque entregas direto daqui ou adicione uma prioridade rápida.
              </p>
            </div>
            {state.profile.enabledModules.includes("week") && (
              <button
                type="button"
                onClick={() => setActiveModule("week")}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-lime-border)] hover:text-[var(--accent-lime-text)] cursor-pointer shrink-0"
              >
                <span>Abrir Agenda</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Quick 1-line add (pill style aligned with +500ml / Criar tarefa) */}
          {!isReadOnly && (
            <form onSubmit={handleQuickAddTask} className="mt-4 flex items-center gap-2">
              <input
                ref={quickInputRef}
                type="text"
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
                placeholder="Adicionar tarefa para hoje e pressionar Enter..."
                aria-label="Adicionar tarefa rápida para hoje"
                className="cl-input flex-1 min-w-0 h-10 rounded-full px-4 text-sm"
              />
              <button
                type="submit"
                aria-label="Adicionar tarefa"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-4 font-display text-xs font-bold text-[#09090B] transition-colors cursor-pointer shrink-0"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span className="hidden sm:inline">Adicionar</span>
              </button>
            </form>
          )}

          {/* Task list (shows ALL tasks for today with clean internal scroll when long) */}
          <div className="mt-4 space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {todayTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-glass)] bg-[var(--surface-subtle)] px-4 py-8 text-center">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Nenhuma tarefa registrada para hoje.
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Adicione sua prioridade principal acima para começar com foco.
                </p>
              </div>
            ) : (
              todayTasks.map((task) => {
                const done = isTaskCompletedOnDate(task, effectiveTodayKey);
                const catObj = categoryMap.get(task.category);
                const dotColor = catObj
                  ? TASK_TAG_COLOR_CLASSES[catObj.color].dot
                  : "bg-[var(--accent-lime-fill)]";
                const catName = catObj?.name ?? task.category;

                return (
                  <button
                    key={task.id}
                    type="button"
                    disabled={isReadOnly}
                    onClick={() => toggleTask(task.id, effectiveTodayKey)}
                    className={`w-full flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-all ${
                      isReadOnly ? "cursor-default" : "cursor-pointer"
                    } ${
                      done
                        ? "border-[var(--border-glass)] bg-transparent opacity-75"
                        : `border-[var(--border-glass)] bg-[var(--surface-subtle)] ${!isReadOnly ? "hover:border-[var(--border-strong)]" : ""}`
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        done
                          ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                          : "border-[var(--border-strong)] bg-transparent"
                      }`}
                    >
                      {done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </span>

                    <span
                      className={`flex-1 text-sm min-w-0 truncate ${
                        done
                          ? "line-through text-[var(--text-secondary)]"
                          : "text-[var(--text-primary)] font-medium"
                      }`}
                    >
                      {task.title}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {task.time && (
                        <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] tabular-nums">
                          <Clock className="h-3 w-3" />
                          {task.time}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
                        <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                        {catName}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </GlassCard>

        {/* Metas de 2027 em destaque */}
        <GlassCard className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Metas de 2027
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Seus objetivos de médio prazo em destaque.
                </p>
              </div>
              {state.profile.enabledModules.includes("goals") && (
                <button
                  type="button"
                  onClick={() => setActiveModule("goals")}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-lime-border)] hover:text-[var(--accent-lime-text)] cursor-pointer shrink-0"
                >
                  <span>Ver todas</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="mt-4 space-y-3">
              {featuredGoals.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-glass)] bg-[var(--surface-subtle)] px-4 py-8 text-center">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    Defina suas primeiras metas para 2027.
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Organize objetivos por área da vida e acompanhe marcos reais.
                  </p>
                </div>
              ) : (
                featuredGoals.map((goal) => {
                  const goalCat = goalCategoryMap.get(goal.area);
                  const areaLabel =
                    goalCat?.name ?? GOAL_AREA_LABELS[goal.area] ?? "Pessoal";
                  const colorStyle = goalCat
                    ? GOAL_CATEGORY_COLOR_CLASSES[goalCat.color]
                    : GOAL_CATEGORY_COLOR_CLASSES.purple;

                  return (
                    <div
                      key={goal.id}
                      className="rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold max-w-[75%] ${colorStyle.badge}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${colorStyle.dot}`}
                          />
                          <span className="truncate">{areaLabel}</span>
                        </span>
                        <span className="font-display text-xs font-bold text-[var(--text-primary)] tabular-nums">
                          {goal.progress}%
                        </span>
                      </div>
                      <p className="mt-2 text-sm font-medium text-[var(--text-primary)] line-clamp-2">
                        {goal.title}
                      </p>
                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
                        <motion.div
                          className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[var(--accent-lime-fill)]"
                          initial={false}
                          animate={{ width: `${goal.progress}%` }}
                          transition={{
                            type: "spring",
                            stiffness: 200,
                            damping: 26,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </GlassCard>

        {/* Hábitos da semana */}
        <GlassCard className="lg:col-span-12">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Hábitos da semana
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Clique em qualquer dia até hoje para registrar ou atualizar sua
                consistência.
              </p>
            </div>
            {state.profile.enabledModules.includes("habits") && (
              <button
                type="button"
                onClick={() => setActiveModule("habits")}
                className="inline-flex items-center self-start sm:self-auto gap-1 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-lime-border)] hover:text-[var(--accent-lime-text)] cursor-pointer"
              >
                <span>Abrir Hábitos e Heatmap</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {visibleHabits.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--text-secondary)]">
              Adicione ou reexiba hábitos nas Configurações para visualizar a
              grade semanal.
            </p>
          ) : (
            <div className="mt-5 overflow-x-auto -mx-2 px-2">
              <div className="min-w-[520px]">
                <div className="grid grid-cols-[minmax(140px,1.5fr)_repeat(7,minmax(44px,1fr))] items-center gap-2 pb-2 border-b border-[var(--border-glass)]">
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
                      className="grid grid-cols-[minmax(140px,1.5fr)_repeat(7,minmax(44px,1fr))] items-center gap-2 py-2.5"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {habit.name}
                        </p>
                        {habit.kind === "quantitative" && (
                          <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                            Meta: {habit.dailyTarget} {habit.unit ?? ""}
                          </p>
                        )}
                      </div>

                      {weekDays.map((day) => {
                        const rawValue =
                          state.habitLogs[day.dateKey]?.[habit.id] ?? 0;
                        const done = isHabitCompleted(habit, rawValue);
                        const partial =
                          !done &&
                          habit.kind === "quantitative" &&
                          rawValue > 0;

                        return (
                          <div key={day.dateKey} className="flex justify-center">
                            <motion.button
                              type="button"
                              disabled={day.isFuture}
                              whileTap={day.isFuture ? undefined : { scale: 0.9 }}
                              onClick={() =>
                                handleWeeklyHabitCellClick(
                                  habit.id,
                                  day.dateKey,
                                  habit.kind,
                                  habit.dailyTarget,
                                  done
                                )
                              }
                              aria-label={`${habit.name} em ${day.shortLabel} dia ${day.dayNumber}: ${day.isFuture ? "dia futuro" : done ? "concluído" : "pendente"}`}
                              aria-pressed={done}
                              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all ${
                                day.isFuture
                                  ? "border-[var(--border-glass)] bg-transparent opacity-30 cursor-not-allowed"
                                  : done
                                    ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B] cursor-pointer"
                                    : partial
                                      ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)] cursor-pointer"
                                      : day.isToday
                                        ? "border-[var(--border-strong)] bg-[var(--surface-subtle)] hover:border-[var(--accent-lime-border)] cursor-pointer"
                                        : "border-[var(--border-glass)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)] cursor-pointer"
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
          )}
        </GlassCard>
      </section>
    </div>
  );
}
