"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Droplets,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Trash2,
} from "lucide-react";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { useTheme } from "@/context/ThemeContext";
import {
  createDefaultHabits,
  DEFAULT_ENABLED_MODULES,
  MODULE_METADATA,
  type HabitDefinition,
  type HabitKind,
  type ModuleId,
} from "@/lib/storage";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassSelect } from "@/components/ui/GlassSelect";

const WATER_PRESETS = [2000, 2500, 3000, 3500];

const CONFIGURABLE_MODULES: ModuleId[] = [
  "overview",
  "week",
  "habits",
  "goals",
  "reading",
  "notes",
  "content",
];

const STEP_LABELS = [
  { num: 1, label: "Perfil" },
  { num: 2, label: "Módulos" },
  { num: 3, label: "Hábitos" },
] as const;

export function OnboardingFlow() {
  const { state, completeOnboarding, loadDemoData } = useCreativeLife();
  const { theme, toggleTheme } = useTheme();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState(() =>
    state.profile.name &&
    state.profile.name !== "Creativo" &&
    state.profile.name !== "Criador"
      ? state.profile.name
      : ""
  );
  const [waterGoalMl, setWaterGoalMl] = useState(2500);
  const [waterGoalDraft, setWaterGoalDraft] = useState("2500");
  const [enabledModules, setEnabledModules] = useState<ModuleId[]>([
    ...DEFAULT_ENABLED_MODULES,
  ]);
  const [habits, setHabits] = useState<HabitDefinition[]>(() =>
    createDefaultHabits(2500)
  );

  // Inline custom habit state
  const [newHabitName, setNewHabitName] = useState("");
  const [newHabitKind, setNewHabitKind] = useState<HabitKind>("boolean");
  const [newHabitTarget, setNewHabitTarget] = useState("30");
  const [newHabitUnit, setNewHabitUnit] = useState("min");

  const handleWaterChange = (ml: number) => {
    const safe = Math.max(500, Math.min(8000, ml));
    setWaterGoalMl(safe);
    setWaterGoalDraft(String(safe));
    setHabits((prev) =>
      prev.map((h) => (h.isWater ? { ...h, dailyTarget: safe } : h))
    );
  };

  const commitWaterDraft = () => {
    const parsed = Number(waterGoalDraft);
    handleWaterChange(Number.isFinite(parsed) && parsed > 0 ? parsed : 2500);
  };

  const toggleModuleChoice = (id: ModuleId) => {
    if (id === "overview") return;
    setEnabledModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const handleAddCustomHabit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newHabitName.trim();
    if (!clean) return;
    const created: HabitDefinition = {
      id: `habit-custom-${Date.now().toString(36)}`,
      name: clean,
      kind: newHabitKind,
      dailyTarget:
        newHabitKind === "quantitative"
          ? Math.max(1, Number(newHabitTarget) || 1)
          : 1,
      unit:
        newHabitKind === "quantitative"
          ? newHabitUnit.trim() || "un"
          : undefined,
      icon: "sparkles",
    };
    setHabits((prev) => [...prev, created]);
    setNewHabitName("");
  };

  const handleRemoveHabit = (id: string) => {
    setHabits((prev) => prev.filter((h) => h.id !== id));
  };

  const handleFinish = () => {
    completeOnboarding({
      name: name.trim() || "Creativo",
      waterGoalMl,
      enabledModules,
      habits,
    });
  };

  const progressPct = (step / 3) * 100;

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-4 py-8 sm:py-14">
      <div className="w-full max-w-2xl">
        {/* Top bar: Brand + Step Pills + Theme Toggle */}
        <div className="mb-7 flex items-center justify-between gap-3">
          <BrandLogo />

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass)] backdrop-blur-xl px-2.5 py-1.5">
              {STEP_LABELS.map((item) => {
                const active = step === item.num;
                const done = step > item.num;
                return (
                  <span
                    key={item.num}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-display font-semibold transition-colors ${
                      active
                        ? "bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]"
                        : done
                          ? "text-[var(--accent-lime-text)]"
                          : "text-[var(--text-secondary)]"
                    }`}
                  >
                    <span className="tabular-nums">{item.num}.</span>
                    <span>{item.label}</span>
                  </span>
                );
              })}
            </div>

            <span className="sm:hidden text-xs font-display font-semibold text-[var(--text-secondary)] tabular-nums">
              Passo {step}/3
            </span>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Alternar modo claro e escuro"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Sleek Gradient Progress Rail */}
        <div className="mb-6 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)] border border-[var(--border-glass)]">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] via-[#A3E635] to-[#B8FF00]"
            initial={false}
            animate={{ width: `${progressPct}%` }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
          />
        </div>

        <GlassCard padding="lg" interactive={false}>
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-purple-text)]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Sistema Operacional Pessoal
                  </span>
                  <h1 className="mt-4 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                    Configure seu espaço no{" "}
                    <span className="text-[var(--accent-lime-text)]">
                      Creative Life
                    </span>
                  </h1>
                  <p className="mt-2 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                    Em três passos rápidos você personaliza seu perfil, escolhe os
                    módulos ativos e define os hábitos da sua rotina diária.
                  </p>
                </div>

                <div className="space-y-5">
                  <div>
                    <label
                      htmlFor="onboarding-name"
                      className="block text-sm font-medium text-[var(--text-primary)] mb-2"
                    >
                      Como devemos te chamar?
                    </label>
                    <input
                      id="onboarding-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex.: Ana, Lucas, Carla..."
                      autoFocus
                      className="cl-input w-full rounded-xl px-4 py-3 text-base"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)] mb-2.5">
                      <Droplets className="h-4 w-4 text-[var(--accent-lime-text)]" />
                      Meta diária de hidratação
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {WATER_PRESETS.map((preset) => {
                        const active = waterGoalMl === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleWaterChange(preset)}
                            className={`rounded-xl border px-3 py-2.5 text-sm font-display font-bold tabular-nums transition-all cursor-pointer ${
                              active
                                ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B] lime-glow"
                                : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                            }`}
                          >
                            {(preset / 1000).toFixed(1)}L
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex items-center gap-3">
                      <label
                        htmlFor="onboarding-water-custom"
                        className="text-xs text-[var(--text-secondary)] whitespace-nowrap"
                      >
                        Personalizado (ml):
                      </label>
                      <input
                        id="onboarding-water-custom"
                        type="number"
                        min={500}
                        max={8000}
                        step={100}
                        value={waterGoalDraft}
                        onChange={(e) => {
                          setWaterGoalDraft(e.target.value);
                          const parsed = Number(e.target.value);
                          if (
                            Number.isFinite(parsed) &&
                            parsed >= 500 &&
                            parsed <= 8000
                          ) {
                            setWaterGoalMl(parsed);
                            setHabits((prev) =>
                              prev.map((h) =>
                                h.isWater ? { ...h, dailyTarget: parsed } : h
                              )
                            );
                          }
                        }}
                        onBlur={commitWaterDraft}
                        className="cl-input w-32 rounded-xl px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-[var(--border-glass)]">
                  <button
                    type="button"
                    onClick={() => void loadDemoData()}
                    className="text-xs font-medium text-[var(--text-secondary)] underline-offset-4 hover:text-[var(--text-primary)] hover:underline py-2 cursor-pointer text-center sm:text-left"
                  >
                    Explorar com dados de demonstração
                  </button>

                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B8FF00] px-6 py-3 font-display text-sm font-bold text-[#09090B] lime-glow transition-transform hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
                  >
                    <span>Continuar</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    Escolha seus módulos ativos
                  </h2>
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                    Ative somente o que faz sentido para sua rotina. Todos os
                    módulos podem ser ajustados depois nas Configurações.
                  </p>
                </div>

                {/* Uniform 7-card grid: identical clean layout across all modules */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {CONFIGURABLE_MODULES.map((id, idx) => {
                    const meta = MODULE_METADATA[id];
                    const active = enabledModules.includes(id);
                    const isOddLast =
                      idx === CONFIGURABLE_MODULES.length - 1 &&
                      CONFIGURABLE_MODULES.length % 2 === 1;

                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={meta.locked}
                        onClick={() => toggleModuleChoice(id)}
                        className={`text-left rounded-2xl border p-4 transition-all flex flex-col justify-between ${
                          isOddLast ? "sm:col-span-2" : ""
                        } ${
                          meta.locked ? "cursor-default" : "cursor-pointer"
                        } ${
                          active
                            ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)]"
                            : "border-[var(--border-glass)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                              {meta.label}
                            </span>
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                active
                                  ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                                  : "border-[var(--border-strong)] bg-transparent"
                              }`}
                            >
                              {active && (
                                <Check className="h-3 w-3 stroke-[3]" />
                              )}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {meta.description}
                          </p>
                        </div>

                        {meta.locked && (
                          <p className="mt-2.5 text-[11px] font-semibold text-[var(--accent-lime-text)]">
                            Sempre ativo
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-4 flex items-center justify-between gap-3 border-t border-[var(--border-glass)]">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Voltar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-2 rounded-full bg-[#B8FF00] px-6 py-2.5 font-display text-sm font-bold text-[#09090B] lime-glow cursor-pointer"
                  >
                    <span>Continuar</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    Defina seus hábitos iniciais
                  </h2>
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                    Você tem controle total: remova qualquer hábito sugerido ou
                    crie novos hábitos simples ou quantitativos.
                  </p>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {habits.map((habit) => (
                    <div
                      key={habit.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {habit.name}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                          {habit.kind === "quantitative"
                            ? `Meta diária: ${habit.dailyTarget} ${habit.unit ?? ""}`
                            : "Check-in diário simples"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveHabit(habit.id)}
                        aria-label={`Remover hábito ${habit.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Inline add custom habit */}
                <form
                  onSubmit={handleAddCustomHabit}
                  className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3.5 space-y-3"
                >
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Adicionar hábito personalizado
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newHabitName}
                      onChange={(e) => setNewHabitName(e.target.value)}
                      placeholder="Ex.: Meditação, Inglês, Caminhada..."
                      className="cl-input flex-1 min-w-0 rounded-xl px-3 py-2 text-sm"
                    />
                    <GlassSelect
                      value={newHabitKind}
                      onChange={(val) => setNewHabitKind(val as HabitKind)}
                      ariaLabel="Tipo de hábito"
                      className="sm:w-44"
                      options={[
                        { value: "boolean", label: "Simples (check)" },
                        { value: "quantitative", label: "Quantitativo" },
                      ]}
                    />
                  </div>

                  {newHabitKind === "quantitative" && (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        value={newHabitTarget}
                        onChange={(e) => setNewHabitTarget(e.target.value)}
                        placeholder="Meta"
                        className="cl-input w-24 shrink-0 rounded-xl px-3 py-2 text-sm tabular-nums"
                      />
                      <input
                        type="text"
                        value={newHabitUnit}
                        onChange={(e) => setNewHabitUnit(e.target.value)}
                        placeholder="Unidade (min, pág, km)"
                        className="cl-input flex-1 min-w-0 rounded-xl px-3 py-2 text-sm"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-hover)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lime-border)] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
                    <span>Adicionar à lista</span>
                  </button>
                </form>

                <div className="pt-4 flex items-center justify-between gap-3 border-t border-[var(--border-glass)]">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Voltar</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFinish}
                    className="inline-flex items-center gap-2 rounded-full bg-[#B8FF00] px-6 py-2.5 font-display text-sm font-bold text-[#09090B] lime-glow cursor-pointer"
                  >
                    <Check className="h-4 w-4 stroke-[2.5]" />
                    <span>Entrar no Creative Life</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </GlassCard>
      </div>
    </div>
  );
}
