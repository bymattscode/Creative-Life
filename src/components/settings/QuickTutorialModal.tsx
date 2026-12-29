"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  CalendarDays,
  Check,
  Flame,
  ShieldCheck,
  Target,
} from "lucide-react";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { GlassModal } from "@/components/ui/GlassModal";

interface TutorialStep {
  title: string;
  eyebrow: string;
  description: string;
  highlights: string[];
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    eyebrow: "Passo 1",
    title: "Agenda & Rotina",
    description:
      "Organize tarefas com horário, recorrência e etiquetas coloridas para visualizar seu dia, sua semana e seu mês com clareza.",
    highlights: [
      "Tarefas com horário, descrição, checklists e recorrência",
      "Etiquetas coloridas personalizáveis e caixa de entrada",
    ],
    icon: CalendarDays,
    accentClass:
      "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]",
  },
  {
    eyebrow: "Passo 2",
    title: "Metas & Radar",
    description:
      "Defina prazos de 3 meses, 6 meses ou anual, acompanhe a contagem regressiva e marque submetas clicando direto no card.",
    highlights: [
      "Categorias personalizadas com 12 cores no Radar de áreas",
      "Marcos expansíveis inline e filtros por prazo e urgência",
    ],
    icon: Target,
    accentClass:
      "border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]",
  },
  {
    eyebrow: "Passo 3",
    title: "Hábitos Diários",
    description:
      "Registre água, treino, estudos ou hábitos personalizados em 1 clique e acompanhe sua consistência anual no mapa de calor.",
    highlights: [
      "Check-in rápido no painel inicial e na grade semanal",
      "Mapa anual de 365 dias com cálculo automático de sequência",
    ],
    icon: Flame,
    accentClass:
      "border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300",
  },
  {
    eyebrow: "Passo 4",
    title: "Alertas & Google Agenda",
    description:
      "Ative notificações Web Push no celular ou computador e sincronize suas tarefas diretamente com o seu Google Agenda nas Configurações.",
    highlights: [
      "Lembretes de tarefas com horário, hábitos e meta de água",
      "Sincronização automática e manual com o Google Agenda",
    ],
    icon: BellRing,
    accentClass:
      "border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300",
  },
  {
    eyebrow: "Passo 5",
    title: "Backup & Segurança",
    description:
      "Seus dados sincronizam automaticamente na nuvem e você pode exportar ou importar um backup em JSON sempre que quiser.",
    highlights: [
      "Sincronização em tempo real entre computador e celular",
      "Exportar e importar backup completo em JSON nas Configurações",
    ],
    icon: ShieldCheck,
    accentClass:
      "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  },
];

export function QuickTutorialModal() {
  const { isTutorialOpen, setIsTutorialOpen, markTutorialSeen } =
    useCreativeLife();
  const [stepIndex, setStepIndex] = useState(0);

  const totalSteps = TUTORIAL_STEPS.length;
  const activeStep = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];
  const Icon = activeStep.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;
  const progressPct = ((stepIndex + 1) / totalSteps) * 100;

  const handleCompleteOrSkip = () => {
    markTutorialSeen();
    setIsTutorialOpen(false);
    setStepIndex(0);
  };

  return (
    <GlassModal
      open={isTutorialOpen}
      onClose={handleCompleteOrSkip}
      title="Como funciona"
      description="Conheça em menos de 1 minuto os recursos essenciais do seu painel."
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleCompleteOrSkip}
            className="rounded-full px-3 py-2 font-display text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            Pular
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-2 font-display text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Anterior</span>
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={handleCompleteOrSkip}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#B8FF00] hover:bg-[#c5ff29] px-5 py-2 font-display text-xs font-bold text-[#09090B] lime-glow transition-colors cursor-pointer"
              >
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Começar a usar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1))
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[#B8FF00] hover:bg-[#c5ff29] px-5 py-2 font-display text-xs font-bold text-[#09090B] lime-glow transition-colors cursor-pointer"
              >
                <span>Próximo</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Step counter + sleek progress rail */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="font-display font-semibold text-[var(--accent-lime-text)]">
              {activeStep.eyebrow}
            </span>
            <span className="font-display font-semibold text-[var(--text-secondary)]">
              {stepIndex + 1}/{totalSteps}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[var(--accent-lime-fill)]"
              initial={false}
              animate={{ width: `${progressPct}%` }}
              transition={{ type: "spring", stiffness: 260, damping: 28 }}
            />
          </div>
        </div>

        {/* Animated Step Body */}
        <AnimatePresence mode="wait">
          <motion.div
            key={stepIndex}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-5 space-y-4"
          >
            <div className="flex items-center gap-3.5">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${activeStep.accentClass}`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
                  {activeStep.title}
                </h3>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {activeStep.description}
            </p>

            <ul className="space-y-2 pt-1">
              {activeStep.highlights.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--text-primary)]"
                >
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--accent-lime-text)]">
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </motion.div>
        </AnimatePresence>

        {/* Step dots */}
        <div className="flex items-center justify-center gap-1.5">
          {TUTORIAL_STEPS.map((s, idx) => {
            const active = idx === stepIndex;
            return (
              <button
                key={s.title}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Ir para passo ${idx + 1}: ${s.title}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  active
                    ? "w-6 bg-[var(--accent-lime-fill)]"
                    : "w-1.5 bg-[var(--border-strong)] hover:bg-[var(--text-secondary)]"
                }`}
              />
            );
          })}
        </div>
      </div>
    </GlassModal>
  );
}
