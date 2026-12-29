"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Bell,
  Calendar,
  Check,
  Clock,
  Cloud,
  Droplets,
  X,
} from "lucide-react";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { acquireBodyScrollLock } from "@/lib/body-scroll-lock";

interface TutorialSlide {
  id: string;
  title: string;
  description: string;
  renderPreview: () => React.ReactNode;
}

const SLIDES: TutorialSlide[] = [
  {
    id: "day",
    title: "Seu dia em 1 tela",
    description:
      "Organize tarefas, horários e etiquetas sem abrir 3 aplicativos diferentes.",
    renderPreview: () => (
      <div className="w-full max-w-[368px] space-y-2.5">
        {/* Completed task row */}
        <div className="flex items-center gap-2.5 rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-white/75 dark:bg-white/[0.03] px-3 py-2.5 backdrop-blur-md">
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] bg-[#B8FF00] text-[#09090B]">
            <Check className="h-2.5 w-2.5 stroke-[3.2]" />
          </span>
          <span className="flex-1 min-w-0 truncate text-xs text-[var(--text-secondary)] line-through">
            Revisar pauta da semana
          </span>
          <span className="shrink-0 text-[10px] font-medium text-[var(--text-muted)] tabular-nums">
            09:30
          </span>
        </div>

        {/* Active task row */}
        <div className="flex items-center gap-2.5 rounded-xl border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#11131B] px-3 py-2.5 shadow-sm">
          <span className="h-4 w-4 shrink-0 rounded-[5px] border border-black/20 dark:border-white/25" />
          <span className="flex-1 min-w-0 truncate text-xs font-medium text-[var(--text-primary)]">
            Gravar roteiro do Reels
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/[0.04] dark:bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] tabular-nums">
            <Clock className="h-2.5 w-2.5" />
            14:00
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            Criador
          </span>
        </div>
      </div>
    ),
  },
  {
    id: "goals",
    title: "Metas com prazo real",
    description:
      "Quebre objetivos de 3, 6 ou 12 meses em marcos práticos e acompanhe a contagem regressiva.",
    renderPreview: () => (
      <div className="w-full max-w-[356px] rounded-2xl border border-black/[0.09] dark:border-white/[0.1] bg-white dark:bg-[#11131B] p-3.5 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent-purple-text)]">
            Saúde
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-black/[0.07] dark:border-white/[0.08] bg-black/[0.03] dark:bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] tabular-nums">
            <Calendar className="h-2.5 w-2.5" />
            Faltam 90 dias
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <p className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
            Correr meia maratona
          </p>
          <span className="font-display text-sm font-bold text-[var(--accent-lime-text)] tabular-nums shrink-0">
            65%
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
          <div className="h-full w-[65%] rounded-full bg-[var(--accent-lime-fill)]" />
        </div>

        <div className="flex items-center gap-2 pt-1 border-t border-black/[0.06] dark:border-white/[0.07]">
          <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] bg-[#B8FF00] text-[#09090B]">
            <Check className="h-2.5 w-2.5 stroke-[3.2]" />
          </span>
          <span className="text-[11px] text-[var(--text-secondary)] line-through truncate">
            Completar 15km sem parar
          </span>
        </div>
      </div>
    ),
  },
  {
    id: "habits",
    title: "Hábitos sem fricção",
    description:
      "Registre água, treino e rotina diária em um clique e mantenha sua sequência ativa.",
    renderPreview: () => (
      <div className="w-full max-w-[368px] grid grid-cols-[1.15fr_0.85fr] gap-2.5">
        {/* Hydration mini card */}
        <div className="rounded-2xl border border-black/[0.09] dark:border-white/[0.1] bg-white dark:bg-[#11131B] p-3 shadow-sm flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-primary)]">
              <Droplets className="h-3 w-3 text-[var(--accent-lime-text)]" />
              Água
            </span>
            <span className="text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums">
              1.75L / 3.0L
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
            <div className="h-full w-[58%] rounded-full bg-[var(--accent-lime-fill)]" />
          </div>

          <span className="inline-flex w-full items-center justify-center rounded-full bg-[#B8FF00] px-2.5 py-1 font-display text-[11px] font-bold text-[#09090B] tabular-nums">
            +500ml
          </span>
        </div>

        {/* Two stacked habit cards */}
        <div className="flex flex-col justify-between gap-2">
          <div className="flex flex-1 items-center justify-between gap-2 rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-3 py-2">
            <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
              Treino
            </span>
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] bg-[#B8FF00] text-[#09090B]">
              <Check className="h-2.5 w-2.5 stroke-[3.2]" />
            </span>
          </div>

          <div className="flex flex-1 items-center justify-between gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#11131B] px-3 py-2">
            <span className="text-xs font-medium text-[var(--text-secondary)] truncate">
              Leitura
            </span>
            <span className="h-4 w-4 shrink-0 rounded-[5px] border border-black/20 dark:border-white/25" />
          </div>
        </div>
      </div>
    ),
  },
  {
    id: "sync",
    title: "Tudo sincronizado",
    description:
      "Receba alertas no celular, conecte seu Google Agenda e exporte seu backup quando quiser.",
    renderPreview: () => (
      <div className="w-full max-w-[368px] space-y-2.5">
        {/* Compact push notification banner */}
        <div className="flex items-center gap-3 rounded-2xl border border-[var(--accent-lime-border)] bg-white dark:bg-[#11131B] px-3.5 py-2.5 shadow-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--accent-lime-text)]">
            <Bell className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-lime-text)] tabular-nums">
              Lembrete · 14:00
            </p>
            <p className="text-xs font-medium text-[var(--text-primary)] truncate">
              Gravar roteiro do Reels em 15 min
            </p>
          </div>
        </div>

        {/* Connected integrations badges */}
        <div className="grid grid-cols-2 gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-white/85 dark:bg-white/[0.03] px-3 py-2">
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                Google Agenda
              </p>
              <p className="text-[10px] text-emerald-700 dark:text-emerald-400">
                Conectado
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-white/85 dark:bg-white/[0.03] px-3 py-2">
            <Cloud className="h-3.5 w-3.5 shrink-0 text-[var(--accent-lime-text)]" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                Nuvem + JSON
              </p>
              <p className="text-[10px] text-[var(--text-secondary)] truncate">
                Backup seguro
              </p>
            </div>
          </div>
        </div>
      </div>
    ),
  },
];

const emptySubscribe = () => () => {};

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

function QuickTutorialDialog({ onClose }: { onClose: () => void }) {
  const [stepIndex, setStepIndex] = useState(0);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const totalSteps = SLIDES.length;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;

  useEffect(() => {
    const previousActiveElement =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const releaseScrollLock = acquireBodyScrollLock();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setStepIndex((prev) => Math.max(0, prev - 1));
        return;
      }

      if (e.key === "Tab") {
        const container = dialogRef.current;
        if (!container) return;

        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.getClientRects().length > 0);

        if (focusables.length === 0) {
          e.preventDefault();
          container.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (
            !active ||
            active === first ||
            active === container ||
            !container.contains(active)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !container.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);
    dialogRef.current?.focus();

    return () => {
      releaseScrollLock();
      document.removeEventListener("keydown", handleKeyDown, true);
      if (previousActiveElement && previousActiveElement.isConnected) {
        previousActiveElement.focus();
      }
    };
  }, [onClose, totalSteps]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        onClick={onClose}
        className="fixed inset-0 bg-[var(--backdrop-overlay)] backdrop-blur-md"
      />

      {/* Compact 2-Zone Editorial Modal */}
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        initial={
          prefersReducedMotion
            ? { opacity: 0 }
            : { opacity: 0, y: 18, scale: 0.975 }
        }
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={
          prefersReducedMotion
            ? { opacity: 0 }
            : { opacity: 0, y: 12, scale: 0.98 }
        }
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-[480px] rounded-2xl overflow-hidden bg-white dark:bg-[#090B10] border border-black/[0.08] dark:border-white/[0.08] shadow-2xl outline-none"
      >
        {/* Floating Discreet Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar tutorial"
          className="absolute top-3.5 right-3.5 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] dark:border-white/[0.1] bg-white/80 dark:bg-[#11131B]/80 backdrop-blur-md text-[var(--text-secondary)] transition-colors hover:bg-white dark:hover:bg-[#181B26] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Zone 1: Visual Stage (Fixed Height with Mobile Clearance for Close Button) */}
        <div className="relative h-[220px] sm:h-[208px] overflow-hidden border-b border-black/[0.06] dark:border-white/[0.07] bg-slate-50/75 dark:bg-[#06070B]">
          {/* Subtle architectural fine grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "linear-gradient(to right, var(--border-glass) 1px, transparent 1px), linear-gradient(to bottom, var(--border-glass) 1px, transparent 1px)",
              backgroundSize: "24px 24px",
              maskImage:
                "radial-gradient(ellipse 80% 80% at 50% 50%, black 40%, transparent 100%)",
            }}
          />

          {/* Controlled radial neon-lime glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(132,204,22,0.13),transparent_68%)] dark:bg-[radial-gradient(ellipse_at_50%_0%,rgba(184,255,0,0.09),transparent_68%)]"
          />

          {/* Permanently Mounted Overlapping Preview Layers (Zero Blank Flash) */}
          {SLIDES.map((slide, idx) => {
            const isActive = idx === stepIndex;
            const yOffset = idx < stepIndex ? -6 : idx > stepIndex ? 8 : 0;

            return (
              <motion.div
                key={slide.id}
                aria-hidden={!isActive}
                initial={false}
                animate={{
                  opacity: isActive ? 1 : 0,
                  y: prefersReducedMotion ? 0 : yOffset,
                  scale: prefersReducedMotion ? 1 : isActive ? 1 : 0.98,
                }}
                transition={{
                  duration: prefersReducedMotion ? 0.01 : 0.24,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className={`absolute inset-0 flex items-center justify-center px-5 pt-12 pb-4 sm:py-5 ${
                  isActive ? "z-10" : "z-0 pointer-events-none"
                }`}
              >
                {slide.renderPreview()}
              </motion.div>
            );
          })}
        </div>

        {/* Zone 2: Editorial Copy + Minimalist Footer */}
        <div className="px-6 pt-5 pb-5">
          {/* Zero-jump overlapping text stack */}
          <div className="grid">
            {SLIDES.map((slide, idx) => {
              const isActive = idx === stepIndex;
              return (
                <motion.div
                  key={slide.id}
                  aria-hidden={!isActive}
                  initial={false}
                  animate={{
                    opacity: isActive ? 1 : 0,
                    y: prefersReducedMotion ? 0 : isActive ? 0 : 4,
                  }}
                  transition={{
                    duration: prefersReducedMotion ? 0.01 : 0.22,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className={`[grid-area:1/1] ${
                    isActive ? "z-10" : "z-0 pointer-events-none select-none"
                  }`}
                >
                  <h2
                    id={isActive ? titleId : undefined}
                    className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]"
                  >
                    {slide.title}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {slide.description}
                  </p>
                </motion.div>
              );
            })}
          </div>

          {/* Minimalist Footer: 1 Progress Indicator (generous touch targets) + Clean Nav Buttons */}
          <div className="mt-6 flex items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Passos do tutorial"
              className="flex items-center gap-1"
            >
              {SLIDES.map((slide, idx) => {
                const isActive = idx === stepIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Passo ${idx + 1}: ${slide.title}`}
                    onClick={() => setStepIndex(idx)}
                    className="group py-2 px-0.5 flex items-center cursor-pointer"
                  >
                    <span
                      className={`block h-1.5 rounded-full transition-all duration-200 ${
                        isActive
                          ? "w-7 bg-[var(--accent-lime-fill)]"
                          : "w-2.5 bg-black/15 dark:bg-white/15 group-hover:bg-black/30 dark:group-hover:bg-white/30"
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() =>
                    setStepIndex((prev) => Math.max(0, prev - 1))
                  }
                  className="rounded-full px-3.5 py-2 font-display text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Voltar
                </button>
              )}

              {isLast ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full bg-[#B8FF00] hover:bg-[#c5ff29] px-5 py-2 font-display text-xs font-bold text-[#09090B] lime-glow transition-colors cursor-pointer"
                >
                  Começar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1))
                  }
                  className="rounded-full bg-[#B8FF00] hover:bg-[#c5ff29] px-5 py-2 font-display text-xs font-bold text-[#09090B] lime-glow transition-colors cursor-pointer"
                >
                  Próximo
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export function QuickTutorialModal() {
  const { isTutorialOpen, setIsTutorialOpen, markTutorialSeen } =
    useCreativeLife();

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const handleClose = useCallback(() => {
    markTutorialSeen();
    setIsTutorialOpen(false);
  }, [markTutorialSeen, setIsTutorialOpen]);

  if (!isClient) {
    return null;
  }

  return createPortal(
    <AnimatePresence>
      {isTutorialOpen && (
        <QuickTutorialDialog
          key="quick-tutorial-dialog"
          onClose={handleClose}
        />
      )}
    </AnimatePresence>,
    document.body
  );
}
