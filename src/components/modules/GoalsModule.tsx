"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  Edit3,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import {
  GOAL_AREA_LABELS,
  type Goal2027,
  type GoalArea,
  type GoalMilestone,
} from "@/lib/storage";
import { formatShortPtBrDate } from "@/lib/date-utils";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassModal } from "@/components/ui/GlassModal";
import { GlassSelect } from "@/components/ui/GlassSelect";
import {
  LifeAreasRadarChart,
  type RadarAreaDatum,
} from "@/components/ui/LifeAreasRadarChart";
import { ProgressRing } from "@/components/ui/ProgressRing";

const GOAL_AREAS: GoalArea[] = [
  "saude",
  "estudos",
  "financeiro",
  "pessoal",
  "criador",
];

const RADAR_SHORT_LABELS: Record<GoalArea, string> = {
  saude: "Saúde",
  estudos: "Estudos",
  financeiro: "Financeiro",
  pessoal: "Pessoal",
  criador: "Criador",
};

type AreaFilter = "all" | GoalArea;

interface GoalFormModalProps {
  open: boolean;
  editingGoal: Goal2027 | null;
  onClose: () => void;
  onSave: (
    payload: Omit<Goal2027, "id" | "createdAt">,
    editingId?: string
  ) => void;
  onDelete?: (id: string) => void;
}

function GoalFormContent({
  editingGoal,
  onClose,
  onSave,
  onDelete,
}: Omit<GoalFormModalProps, "open">) {
  const [title, setTitle] = useState(editingGoal?.title ?? "");
  const [description, setDescription] = useState(
    editingGoal?.description ?? ""
  );
  const [area, setArea] = useState<GoalArea>(editingGoal?.area ?? "saude");
  const [progress, setProgress] = useState(editingGoal?.progress ?? 0);
  const [targetDate, setTargetDate] = useState(
    editingGoal?.targetDate ?? "2027-12-31"
  );
  const [milestones, setMilestones] = useState<GoalMilestone[]>(
    editingGoal?.milestones ?? []
  );
  const [milestoneDraft, setMilestoneDraft] = useState("");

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
        milestones,
      },
      editingGoal?.id
    );
    onClose();
  };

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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="goal-area"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Área da vida
          </label>
          <GlassSelect
            id="goal-area"
            value={area}
            onChange={(val) => setArea(val as GoalArea)}
            ariaLabel="Área da vida"
            options={GOAL_AREAS.map((a) => ({
              value: a,
              label: GOAL_AREA_LABELS[a],
            }))}
          />
        </div>

        <div>
          <label
            htmlFor="goal-date"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Prazo desejado
          </label>
          <input
            id="goal-date"
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm tabular-nums"
          />
        </div>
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
            className="cl-input flex-1 rounded-xl px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={handleAddMilestone}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface-hover)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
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
                className="text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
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

function MilestonesModalContent({
  goal,
  onToggleMilestone,
  onAddMilestone,
  onDeleteMilestone,
  onEditGoal,
  onClose,
}: {
  goal: Goal2027;
  onToggleMilestone: (milestoneId: string) => void;
  onAddMilestone: (title: string) => void;
  onDeleteMilestone: (milestoneId: string) => void;
  onEditGoal: () => void;
  onClose: () => void;
}) {
  const [newMilestoneTitle, setNewMilestoneTitle] = useState("");
  const doneCount = goal.milestones.filter((m) => m.completed).length;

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
          <span className="rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-purple-text)]">
            {GOAL_AREA_LABELS[goal.area]}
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
  const { state, addGoal, updateGoal, deleteGoal, toggleGoalMilestone } =
    useCreativeLife();

  const [areaFilter, setAreaFilter] = useState<AreaFilter>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal2027 | null>(null);
  const [milestonesGoalId, setMilestonesGoalId] = useState<string | null>(null);
  const [editingPctGoalId, setEditingPctGoalId] = useState<string | null>(null);
  const [pctDraft, setPctDraft] = useState("");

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
      GOAL_AREAS.map((area) => {
        const areaGoals = state.goals.filter((g) => g.area === area);
        const avg =
          areaGoals.length > 0
            ? Math.round(
                areaGoals.reduce((acc, g) => acc + g.progress, 0) /
                  areaGoals.length
              )
            : 0;
        return {
          area,
          shortLabel: RADAR_SHORT_LABELS[area],
          progress: avg,
          count: areaGoals.length,
        };
      }),
    [state.goals]
  );

  const filteredGoals = useMemo(() => {
    if (areaFilter === "all") return state.goals;
    return state.goals.filter((g) => g.area === areaFilter);
  }, [state.goals, areaFilter]);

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

  return (
    <div className="space-y-6">
      {/* Hero Summary + Compact Life Areas Radar Chart (tightly composed, zero middle gap) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <GlassCard padding="md" className="h-full">
          <div className="h-full flex flex-col justify-center gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <ProgressRing
                value={overallProgress}
                size={116}
                strokeWidth={10}
                sublabel="Geral 2027"
              />
              <div>
                <p className="text-xs font-semibold text-[var(--accent-purple-text)]">
                  Visão de longo prazo
                </p>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  Metas 2027
                </h1>
                <p className="mt-1.5 text-sm text-[var(--text-secondary)] leading-relaxed">
                  Transforme objetivos grandes em marcos claros por área da vida
                  e acompanhe sua evolução real ao longo do ano.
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
                Progresso médio das 5 áreas da vida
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

      {/* Area Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "all", label: "Todas" },
            ...GOAL_AREAS.map((a) => ({ id: a, label: GOAL_AREA_LABELS[a] })),
          ] as { id: AreaFilter; label: string }[]
        ).map((tab) => {
          const active = areaFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAreaFilter(tab.id)}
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
                  className="absolute inset-0 rounded-full bg-[#B8FF00] lime-glow"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Uniform-Height Goals Grid (all cards compact, zero inline milestone lists) */}
      {filteredGoals.length === 0 ? (
        <GlassCard padding="lg" className="text-center">
          <Target className="mx-auto h-7 w-7 text-[var(--accent-lime-text)]" />
          <h2 className="mt-3 font-display text-lg font-bold text-[var(--text-primary)]">
            Nenhuma meta nesta área ainda
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Crie sua primeira meta 2027 para começar a medir seu avanço.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#B8FF00] px-5 py-2.5 font-display text-xs font-bold text-[#09090B] lime-glow cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Criar primeira meta</span>
          </button>
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {filteredGoals.map((goal) => {
            const hasMilestones = goal.milestones.length > 0;
            const doneMilestones = goal.milestones.filter(
              (m) => m.completed
            ).length;

            return (
              <GlassCard key={goal.id} padding="md" className="h-full">
                <div className="h-full flex flex-col justify-between gap-4">
                  {/* Top Section */}
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-purple-text)]">
                          {GOAL_AREA_LABELS[goal.area]}
                        </span>
                        {goal.targetDate && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)] tabular-nums">
                            <Calendar className="h-3 w-3" />
                            {formatShortPtBrDate(goal.targetDate)}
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
                        onClick={() => setMilestonesGoalId(goal.id)}
                        className="mt-3 text-left group/title cursor-pointer"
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
                  </div>

                  {/* Bottom Progress Section (identical compact vertical footprint across every card) */}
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
                          onClick={() => setMilestonesGoalId(goal.id)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-3 py-1 font-display text-[11px] font-semibold text-[var(--accent-purple-text)] hover:border-[var(--accent-lime-border)] hover:text-[var(--accent-lime-text)] transition-colors tabular-nums cursor-pointer"
                        >
                          <CheckSquare className="h-3 w-3 shrink-0" />
                          <span>
                            Marcos {doneMilestones}/{goal.milestones.length}
                          </span>
                          <ArrowUpRight className="h-3 w-3 shrink-0" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setMilestonesGoalId(goal.id)}
                        aria-label={`Abrir marcos de ${goal.title}`}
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
                    </div>
                  )}
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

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
        title={editingGoal ? "Editar meta 2027" : "Nova meta 2027"}
        description="Defina a área da vida, o objetivo principal e, se desejar, marcos práticos."
      >
        {modalOpen && (
          <GoalFormContent
            key={editingGoal?.id ?? "new-goal"}
            editingGoal={editingGoal}
            onClose={() => setModalOpen(false)}
            onSave={handleSaveGoal}
            onDelete={deleteGoal}
          />
        )}
      </GlassModal>
    </div>
  );
}
