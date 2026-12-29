"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  Droplets,
  Dumbbell,
  Flame,
  Moon,
  Pill,
  Plus,
  Sun,
  X,
} from "lucide-react";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { useTheme } from "@/context/ThemeContext";
import {
  createDefaultHabits,
  DEFAULT_ENABLED_MODULES,
  MODULE_METADATA,
  type HabitDefinition,
  type HabitIcon,
  type HabitKind,
  type ModuleId,
} from "@/lib/storage";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { MODULE_ICONS } from "@/components/layout/TopNav";

type StepNumber = 1 | 2 | 3;

const WATER_PRESETS = [2000, 2500, 3000, 3500] as const;

const CONFIGURABLE_MODULES: ModuleId[] = [
  "overview",
  "week",
  "habits",
  "goals",
  "reading",
  "notes",
  "content",
];

const MODULE_SHORT_DESCRIPTIONS: Record<ModuleId, string> = {
  overview: "Resumo diário e métricas",
  week: "Tarefas, rotina e agenda",
  habits: "Check-ins e consistência",
  goals: "Objetivos e marcos",
  reading: "Estante e citações",
  notes: "Ideias e checklists",
  content: "Roteiros e calendário editorial",
};

const STEP_META: Record<StepNumber, { label: string }> = {
  1: { label: "Perfil" },
  2: { label: "Módulos" },
  3: { label: "Hábitos" },
};

const SUGGESTED_HABIT_ORDER = [
  "habit-agua",
  "habit-treino",
  "habit-estudos",
  "habit-leitura",
  "habit-suplementacao",
] as const;

const MEDITATION_SUGGESTION: HabitDefinition = {
  id: "habit-meditacao",
  name: "Meditação",
  kind: "boolean",
  dailyTarget: 1,
  icon: "moon",
};

const HABIT_ICON_MAP: Partial<
  Record<HabitIcon, React.ComponentType<{ className?: string }>>
> = {
  droplets: Droplets,
  dumbbell: Dumbbell,
  brain: Brain,
  book: BookOpen,
  pill: Pill,
  moon: Moon,
  flame: Flame,
};

interface CustomHabitEntry {
  habit: HabitDefinition;
  active: boolean;
}

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

function formatLiters(ml: number): string {
  const liters = ml / 1000;
  return ml % 100 === 0 ? `${liters.toFixed(1)}L` : `${liters.toFixed(2)}L`;
}

function normalizeHabitKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function createCustomHabitId(): string {
  const suffix =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return `habit-custom-${suffix}`;
}

export function OnboardingFlow() {
  const { state, completeOnboarding } = useCreativeLife();
  const { theme, toggleTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();

  const [step, setStep] = useState<StepNumber>(1);
  const [direction, setDirection] = useState<1 | -1>(1);

  const [name, setName] = useState(() =>
    state.profile.name &&
    state.profile.name !== "Creativo" &&
    state.profile.name !== "Criador"
      ? state.profile.name
      : ""
  );

  const [waterGoalMl, setWaterGoalMl] = useState(2500);
  const [waterGoalDraft, setWaterGoalDraft] = useState("2500");
  const [showCustomWater, setShowCustomWater] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const customWaterInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(min-width: 640px)").matches
    ) {
      nameInputRef.current?.focus();
    }
  }, []);

  const [enabledModules, setEnabledModules] = useState<ModuleId[]>([
    ...DEFAULT_ENABLED_MODULES,
  ]);

  const [activeSuggestedIds, setActiveSuggestedIds] = useState<string[]>([
    ...SUGGESTED_HABIT_ORDER,
  ]);
  const [customHabits, setCustomHabits] = useState<CustomHabitEntry[]>([]);

  const [newHabitName, setNewHabitName] = useState("");
  const [newHabitKind, setNewHabitKind] = useState<HabitKind>("boolean");
  const [newHabitTarget, setNewHabitTarget] = useState("30");
  const [newHabitUnit, setNewHabitUnit] = useState("min");

  const suggestedHabits = useMemo<HabitDefinition[]>(() => {
    const defaultsById = new Map(
      createDefaultHabits(waterGoalMl).map((h) => [h.id, h])
    );
    const orderedDefaults = SUGGESTED_HABIT_ORDER.map((id) =>
      defaultsById.get(id)
    ).filter((h): h is HabitDefinition => Boolean(h));

    return [...orderedDefaults, MEDITATION_SUGGESTION];
  }, [waterGoalMl]);

  const goToStep = (next: StepNumber) => {
    if (next === step) return;
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  const handleWaterPreset = (ml: number) => {
    setShowCustomWater(false);
    setWaterGoalMl(ml);
    setWaterGoalDraft(String(ml));
  };

  const handleOpenCustomWater = () => {
    setShowCustomWater(true);
    setWaterGoalDraft(String(waterGoalMl));
    requestAnimationFrame(() => {
      customWaterInputRef.current?.focus();
      customWaterInputRef.current?.select();
    });
  };

  const commitWaterDraft = (): number => {
    const parsed = Number(waterGoalDraft);
    const safe =
      Number.isFinite(parsed) && parsed > 0
        ? Math.max(500, Math.min(8000, Math.round(parsed)))
        : 2500;
    setWaterGoalMl(safe);
    setWaterGoalDraft(String(safe));
    return safe;
  };

  const toggleModuleChoice = (id: ModuleId) => {
    if (id === "overview") return;
    setEnabledModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const toggleSuggestedHabit = (id: string) => {
    setActiveSuggestedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleCustomHabit = (id: string) => {
    setCustomHabits((prev) =>
      prev.map((entry) =>
        entry.habit.id === id ? { ...entry, active: !entry.active } : entry
      )
    );
  };

  const handleRemoveCustomHabit = (id: string) => {
    setCustomHabits((prev) => prev.filter((entry) => entry.habit.id !== id));
  };

  const handleAddCustomHabit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newHabitName.trim();
    if (!clean) return;

    const normalizedClean = normalizeHabitKey(clean);

    const matchedSuggested = suggestedHabits.find(
      (h) => normalizeHabitKey(h.name) === normalizedClean
    );
    if (matchedSuggested) {
      setActiveSuggestedIds((prev) =>
        prev.includes(matchedSuggested.id)
          ? prev
          : [...prev, matchedSuggested.id]
      );
      setNewHabitName("");
      return;
    }

    const matchedCustom = customHabits.find(
      (entry) => normalizeHabitKey(entry.habit.name) === normalizedClean
    );
    if (matchedCustom) {
      setCustomHabits((prev) =>
        prev.map((entry) =>
          entry.habit.id === matchedCustom.habit.id
            ? { ...entry, active: true }
            : entry
        )
      );
      setNewHabitName("");
      return;
    }

    const parsedTarget = Number(newHabitTarget);
    const safeTarget =
      Number.isFinite(parsedTarget) && parsedTarget > 0
        ? Math.min(100000, Math.max(1, Math.round(parsedTarget)))
        : 1;

    const created: HabitDefinition = {
      id: createCustomHabitId(),
      name: clean,
      kind: newHabitKind,
      dailyTarget: newHabitKind === "quantitative" ? safeTarget : 1,
      unit:
        newHabitKind === "quantitative"
          ? newHabitUnit.trim() || "un"
          : undefined,
      icon: "flame",
    };

    setCustomHabits((prev) => [...prev, { habit: created, active: true }]);
    setNewHabitName("");
  };

  const handleContinueFromStep1 = () => {
    if (showCustomWater) {
      commitWaterDraft();
    }
    goToStep(2);
  };

  const handleFinish = () => {
    const activeHabits: HabitDefinition[] = [
      ...suggestedHabits.filter((h) => activeSuggestedIds.includes(h.id)),
      ...customHabits
        .filter((entry) => entry.active)
        .map((entry) => entry.habit),
    ];

    completeOnboarding({
      name: name.trim() || "Creativo",
      waterGoalMl,
      enabledModules,
      habits: activeHabits,
    });
  };

  const parsedWaterDraft = Number(waterGoalDraft);
  const isCustomWaterInvalid =
    showCustomWater &&
    (waterGoalDraft.trim() === "" ||
      !Number.isFinite(parsedWaterDraft) ||
      parsedWaterDraft < 500 ||
      parsedWaterDraft > 8000);

  const slideVariants: Variants = {
    enter: (dir: 1 | -1) =>
      prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: dir * 18 },
    center: {
      opacity: 1,
      x: 0,
      transition: {
        duration: prefersReducedMotion ? 0.01 : 0.16,
        ease: EASE_OUT,
      },
    },
    exit: (dir: 1 | -1) =>
      prefersReducedMotion
        ? { opacity: 0, transition: { duration: 0.01 } }
        : {
            opacity: 0,
            x: dir * -14,
            transition: { duration: 0.09, ease: "easeIn" },
          },
  };

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-4 py-6 sm:py-8">
      <div className="w-full max-w-[560px]">
        {/* Top bar: Brand + Theme toggle */}
        <div className="mb-3.5 flex items-center justify-between gap-3 px-0.5">
          <BrandLogo />

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Alternar modo claro e escuro"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] dark:border-white/[0.09] bg-white/80 dark:bg-[#090B10]/80 backdrop-blur-md text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] hover:border-black/[0.16] dark:hover:border-white/[0.18] cursor-pointer"
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Obsidian Editorial Card */}
        <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#090B10] border border-black/[0.08] dark:border-white/[0.08] shadow-2xl">
          {/* Subtle top lime wash */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(ellipse_75%_100%_at_50%_0%,rgba(132,204,22,0.08),transparent_72%)] dark:bg-[radial-gradient(ellipse_75%_100%_at_50%_0%,rgba(184,255,0,0.055),transparent_72%)]"
          />

          {/* Integrated Minimalist Progress Header */}
          <div className="relative z-10 px-6 pt-5 pb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
            <div className="flex items-center justify-between gap-3">
              <span className="font-display text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                {step}/3 <span className="mx-1 text-[var(--text-muted)]">•</span>{" "}
                <span className="text-[var(--text-secondary)]">
                  {STEP_META[step].label}
                </span>
              </span>

              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Configuração inicial
              </span>
            </div>

            <div
              role="progressbar"
              aria-valuenow={step}
              aria-valuemin={1}
              aria-valuemax={3}
              aria-label={`Passo ${step} de 3: ${STEP_META[step].label}`}
              className="mt-2.5 grid grid-cols-3 gap-1.5"
            >
              {([1, 2, 3] as StepNumber[]).map((seg) => {
                const filled = seg <= step;
                return (
                  <div
                    key={seg}
                    className={`h-1 rounded-full transition-colors duration-200 ${
                      filled
                        ? "bg-[var(--accent-lime-fill)]"
                        : "bg-black/[0.08] dark:bg-white/[0.09]"
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Step Body with Crisp Lateral Transition and Stable Height */}
          <div className="relative z-10 overflow-x-clip px-6 py-5 sm:min-h-[340px]">
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              {step === 1 && (
                <motion.div
                  key="step-1"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="space-y-5"
                >
                  <div>
                    <h1 className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-[var(--text-primary)]">
                      Como prefere ser chamado?
                    </h1>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      Usamos isso para personalizar seu painel.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="onboarding-name"
                      className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                    >
                      Nome ou apelido
                    </label>
                    <input
                      ref={nameInputRef}
                      id="onboarding-name"
                      type="text"
                      maxLength={80}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleContinueFromStep1();
                        }
                      }}
                      placeholder="Ex.: Ana, Lucas, Carla..."
                      className="w-full rounded-xl border border-black/[0.1] dark:border-white/[0.1] bg-black/[0.02] dark:bg-white/[0.03] px-3.5 py-2.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:outline-none focus:border-[#65A30D]/70 focus:ring-1 focus:ring-[#65A30D]/30 dark:focus:border-[#B8FF00]/60 dark:focus:ring-1 dark:focus:ring-[#B8FF00]/30"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                        <Droplets className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
                        Meta de água diária
                      </span>
                      <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
                        {waterGoalMl} ml
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {WATER_PRESETS.map((preset) => {
                        const active =
                          !showCustomWater && waterGoalMl === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleWaterPreset(preset)}
                            aria-pressed={active}
                            className={`rounded-xl border px-3.5 py-2 font-display text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                              active
                                ? "border-[#65A30D] dark:border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                                : "border-black/[0.08] dark:border-white/[0.09] bg-black/[0.02] dark:bg-white/[0.03] text-[var(--text-primary)] hover:border-black/[0.18] dark:hover:border-white/[0.2]"
                            }`}
                          >
                            {formatLiters(preset)}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={handleOpenCustomWater}
                        aria-pressed={showCustomWater}
                        className={`rounded-xl border px-3.5 py-2 font-display text-xs font-semibold transition-colors cursor-pointer ${
                          showCustomWater
                            ? "border-[#65A30D] dark:border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                            : "border-black/[0.08] dark:border-white/[0.09] bg-black/[0.02] dark:bg-white/[0.03] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-black/[0.18] dark:hover:border-white/[0.2]"
                        }`}
                      >
                        Outro
                      </button>
                    </div>

                    {showCustomWater && (
                      <div className="mt-2.5 flex items-center gap-2.5">
                        <label
                          htmlFor="onboarding-water-custom"
                          className="sr-only"
                        >
                          Meta de água personalizada em mililitros
                        </label>
                        <input
                          ref={customWaterInputRef}
                          id="onboarding-water-custom"
                          type="number"
                          min={500}
                          max={8000}
                          step={100}
                          aria-invalid={isCustomWaterInvalid}
                          aria-describedby="onboarding-water-hint"
                          value={waterGoalDraft}
                          onChange={(e) => {
                            setWaterGoalDraft(e.target.value);
                            const parsed = Number(e.target.value);
                            if (
                              Number.isFinite(parsed) &&
                              parsed >= 500 &&
                              parsed <= 8000
                            ) {
                              setWaterGoalMl(Math.round(parsed));
                            }
                          }}
                          onBlur={commitWaterDraft}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleContinueFromStep1();
                            }
                          }}
                          className={`w-28 rounded-xl border bg-black/[0.02] dark:bg-white/[0.03] px-3 py-1.5 text-sm text-[var(--text-primary)] tabular-nums focus:outline-none focus:ring-1 ${
                            isCustomWaterInvalid
                              ? "border-amber-500/60 focus:border-amber-500/80 focus:ring-amber-500/30"
                              : "border-black/[0.1] dark:border-white/[0.1] focus:border-[#65A30D]/70 focus:ring-[#65A30D]/30 dark:focus:border-[#B8FF00]/60 dark:focus:ring-[#B8FF00]/30"
                          }`}
                        />
                        <span
                          id="onboarding-water-hint"
                          className={`text-xs transition-colors ${
                            isCustomWaterInvalid
                              ? "text-amber-600 dark:text-amber-400 font-medium"
                              : "text-[var(--text-muted)]"
                          }`}
                        >
                          {isCustomWaterInvalid
                            ? "Entre 500 e 8000 ml"
                            : "ml por dia (500 a 8000)"}
                        </span>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div
                  key="step-2"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="space-y-4"
                >
                  <div>
                    <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-[var(--text-primary)]">
                      Monte seu painel
                    </h2>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      Ative só o que faz sentido hoje. Você muda quando quiser.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {CONFIGURABLE_MODULES.map((id, idx) => {
                      const meta = MODULE_METADATA[id];
                      const Icon = MODULE_ICONS[id];
                      const active = enabledModules.includes(id);
                      const isOddLast =
                        idx === CONFIGURABLE_MODULES.length - 1 &&
                        CONFIGURABLE_MODULES.length % 2 === 1;

                      return (
                        <button
                          key={id}
                          type="button"
                          disabled={meta.locked}
                          aria-pressed={active}
                          onClick={() => toggleModuleChoice(id)}
                          className={`group flex items-center gap-2.5 rounded-xl border px-2.5 py-2.5 text-left transition-colors ${
                            isOddLast ? "sm:col-span-2" : ""
                          } ${
                            meta.locked ? "cursor-default" : "cursor-pointer"
                          } ${
                            active
                              ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)]"
                              : "border-black/[0.07] dark:border-white/[0.08] bg-black/[0.015] dark:bg-white/[0.02] hover:border-black/[0.16] dark:hover:border-white/[0.16]"
                          }`}
                        >
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                              active
                                ? "bg-black/[0.06] dark:bg-[#B8FF00]/15 text-[var(--accent-lime-text)]"
                                : "bg-black/[0.04] dark:bg-white/[0.05] text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]"
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-display text-[13px] font-semibold leading-tight text-[var(--text-primary)] truncate">
                                {meta.shortLabel}
                              </span>
                              {meta.locked && (
                                <span className="rounded bg-black/[0.06] dark:bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-medium leading-none text-[var(--text-muted)]">
                                  Fixo
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--text-secondary)] truncate">
                              {MODULE_SHORT_DESCRIPTIONS[id]}
                            </p>
                          </div>

                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                              active
                                ? "border-[#65A30D] dark:border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                                : "border-black/[0.16] dark:border-white/[0.18] bg-transparent"
                            }`}
                          >
                            {active && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {step === 3 && (
                <motion.div
                  key="step-3"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="space-y-4"
                >
                  <div>
                    <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-[var(--text-primary)]">
                      Quais hábitos acompanhar?
                    </h2>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      Toque para ativar ou adicione os seus.
                    </p>
                  </div>

                  {/* Selectable Habit Chips */}
                  <div className="flex flex-wrap gap-2">
                    {suggestedHabits.map((habit) => {
                      const active = activeSuggestedIds.includes(habit.id);
                      const Icon = HABIT_ICON_MAP[habit.icon] ?? Flame;
                      const label = habit.isWater
                        ? `Água (${formatLiters(waterGoalMl)})`
                        : habit.name;

                      return (
                        <button
                          key={habit.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleSuggestedHabit(habit.id)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                            active
                              ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--text-primary)]"
                              : "border-black/[0.08] dark:border-white/[0.09] bg-black/[0.015] dark:bg-white/[0.02] text-[var(--text-muted)] opacity-75 hover:opacity-100 hover:border-black/[0.16] dark:hover:border-white/[0.16]"
                          }`}
                        >
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 ${
                              active
                                ? "text-[var(--accent-lime-text)]"
                                : "text-[var(--text-muted)]"
                            }`}
                          />
                          <span className="tabular-nums">{label}</span>
                          {active && (
                            <Check className="h-3 w-3 shrink-0 text-[var(--accent-lime-text)] stroke-[2.75]" />
                          )}
                        </button>
                      );
                    })}

                    {customHabits.map(({ habit, active }) => {
                      const label =
                        habit.kind === "quantitative"
                          ? `${habit.name} (${habit.dailyTarget}${habit.unit ? ` ${habit.unit}` : ""})`
                          : habit.name;

                      return (
                        <div
                          key={habit.id}
                          className={`inline-flex items-center rounded-full border transition-all ${
                            active
                              ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--text-primary)]"
                              : "border-black/[0.08] dark:border-white/[0.09] bg-black/[0.015] dark:bg-white/[0.02] text-[var(--text-muted)] opacity-75 hover:opacity-100"
                          }`}
                        >
                          <button
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleCustomHabit(habit.id)}
                            className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 text-xs font-medium cursor-pointer"
                          >
                            <Flame
                              className={`h-3.5 w-3.5 shrink-0 ${
                                active
                                  ? "text-[var(--accent-lime-text)]"
                                  : "text-[var(--text-muted)]"
                              }`}
                            />
                            <span className="tabular-nums">{label}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomHabit(habit.id)}
                            aria-label={`Remover hábito ${habit.name}`}
                            className="mr-1 flex h-5 w-5 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Single-line discreet custom habit form */}
                  <form
                    onSubmit={handleAddCustomHabit}
                    className="pt-3.5 border-t border-black/[0.06] dark:border-white/[0.07] space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <label htmlFor="onboarding-new-habit" className="sr-only">
                        Novo hábito personalizado
                      </label>
                      <input
                        id="onboarding-new-habit"
                        type="text"
                        maxLength={60}
                        value={newHabitName}
                        onChange={(e) => setNewHabitName(e.target.value)}
                        placeholder="Novo hábito..."
                        className="flex-1 min-w-0 rounded-xl border border-black/[0.1] dark:border-white/[0.1] bg-black/[0.02] dark:bg-white/[0.03] px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#65A30D]/70 focus:ring-1 focus:ring-[#65A30D]/30 dark:focus:border-[#B8FF00]/60 dark:focus:ring-1 dark:focus:ring-[#B8FF00]/30"
                      />

                      <div
                        role="radiogroup"
                        aria-label="Tipo do novo hábito"
                        className="inline-flex shrink-0 items-center rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-black/[0.025] dark:bg-white/[0.03] p-0.5"
                      >
                        <button
                          type="button"
                          role="radio"
                          aria-checked={newHabitKind === "boolean"}
                          onClick={() => setNewHabitKind("boolean")}
                          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                            newHabitKind === "boolean"
                              ? "bg-white dark:bg-white/[0.12] text-[var(--text-primary)] shadow-xs"
                              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          Simples
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={newHabitKind === "quantitative"}
                          onClick={() => setNewHabitKind("quantitative")}
                          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                            newHabitKind === "quantitative"
                              ? "bg-white dark:bg-white/[0.12] text-[var(--text-primary)] shadow-xs"
                              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          Meta
                        </button>
                      </div>

                      <button
                        type="submit"
                        aria-label="Adicionar hábito"
                        disabled={!newHabitName.trim()}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-black/[0.1] dark:border-white/[0.1] bg-black/[0.04] dark:bg-white/[0.06] text-[var(--text-primary)] transition-colors hover:border-[#65A30D] dark:hover:border-[#B8FF00] hover:bg-[#B8FF00] hover:text-[#09090B] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    {newHabitKind === "quantitative" && (
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="onboarding-new-habit-target"
                          className="text-xs text-[var(--text-muted)] shrink-0"
                        >
                          Meta
                        </label>
                        <input
                          id="onboarding-new-habit-target"
                          type="number"
                          min={1}
                          max={100000}
                          value={newHabitTarget}
                          onChange={(e) => setNewHabitTarget(e.target.value)}
                          placeholder="30"
                          className="w-20 shrink-0 rounded-lg border border-black/[0.1] dark:border-white/[0.1] bg-black/[0.02] dark:bg-white/[0.03] px-2.5 py-1.5 text-xs text-[var(--text-primary)] tabular-nums focus:outline-none focus:border-[#65A30D]/70 dark:focus:border-[#B8FF00]/60"
                        />
                        <label
                          htmlFor="onboarding-new-habit-unit"
                          className="sr-only"
                        >
                          Unidade da meta
                        </label>
                        <input
                          id="onboarding-new-habit-unit"
                          type="text"
                          maxLength={24}
                          value={newHabitUnit}
                          onChange={(e) => setNewHabitUnit(e.target.value)}
                          placeholder="Unidade (min, pág, km)"
                          className="flex-1 min-w-0 rounded-lg border border-black/[0.1] dark:border-white/[0.1] bg-black/[0.02] dark:bg-white/[0.03] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#65A30D]/70 dark:focus:border-[#B8FF00]/60"
                        />
                      </div>
                    )}
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Consistent Footer Across All 3 Steps */}
          <div className="relative z-10 flex items-center justify-between gap-3 border-t border-black/[0.06] dark:border-white/[0.07] bg-black/[0.015] dark:bg-white/[0.015] px-6 py-4">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => goToStep((step - 1) as StepNumber)}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 font-display text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Voltar</span>
              </button>
            ) : (
              <div />
            )}

            {step === 1 && (
              <button
                type="button"
                onClick={handleContinueFromStep1}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B8FF00] hover:bg-[#c5ff29] px-5 py-2.5 font-display text-xs sm:text-[13px] font-bold text-[#09090B] lime-glow transition-colors active:scale-[0.99] cursor-pointer"
              >
                <span>Continuar</span>
                <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            )}

            {step === 2 && (
              <button
                type="button"
                onClick={() => goToStep(3)}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B8FF00] hover:bg-[#c5ff29] px-5 py-2.5 font-display text-xs sm:text-[13px] font-bold text-[#09090B] lime-glow transition-colors active:scale-[0.99] cursor-pointer"
              >
                <span>Continuar</span>
                <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            )}

            {step === 3 && (
              <button
                type="button"
                onClick={handleFinish}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B8FF00] hover:bg-[#c5ff29] px-5 py-2.5 font-display text-xs sm:text-[13px] font-bold text-[#09090B] lime-glow transition-colors active:scale-[0.99] cursor-pointer"
              >
                <span>Abrir meu painel</span>
                <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
