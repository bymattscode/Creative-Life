"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Cloud,
  Flame,
  Monitor,
  Smartphone,
} from "lucide-react";
import { TASK_TAG_COLOR_CLASSES } from "@/lib/storage";
import { FluidSilkBackdrop } from "@/components/landing/FluidSilkBackdrop";
import { SocialPlatformBadge } from "@/components/ui/SocialPlatformIcon";

const SPOTLIGHT_SLIDES = [
  {
    id: "agenda",
    eyebrow: "01 / Agenda & Tarefas",
    title: "Tarefas de hoje",
    summary: "Progresso diário, horários e categorias em um relance.",
  },
  {
    id: "habits",
    eyebrow: "02 / Hábitos & Mapa Anual",
    title: "Mapa de Consistência Anual",
    summary: "Check-ins diários e sequência ativa ao longo do ano.",
  },
  {
    id: "content",
    eyebrow: "03 / Estúdio de Conteúdo",
    title: "Pipeline Kanban",
    summary: "Ideias, roteiros, gravações e posts agendados no mesmo quadro.",
  },
  {
    id: "sync",
    eyebrow: "04 / Sincronização na Nuvem",
    title: "Computador e celular sincronizados",
    summary: "Alterações salvas automaticamente com acesso instantâneo.",
  },
] as const;

const ANNUAL_HEATMAP_PREVIEW: number[][] = [
  [1, 2, 3, 2, 1, 3, 3, 2, 2, 3, 3, 3, 2, 3],
  [2, 3, 2, 1, 2, 3, 2, 3, 3, 2, 3, 3, 3, 2],
  [1, 2, 3, 3, 2, 2, 3, 3, 2, 3, 2, 3, 3, 3],
  [2, 1, 2, 3, 3, 1, 2, 3, 3, 2, 3, 2, 3, 3],
  [1, 3, 3, 2, 2, 3, 3, 2, 3, 3, 3, 3, 2, 3],
];

function getHeatLevelClass(level: number): string {
  switch (level) {
    case 3:
      return "bg-[var(--accent-lime-fill)]";
    case 2:
      return "bg-[var(--accent-lime-fill)]/55";
    case 1:
      return "bg-[var(--accent-purple)]/45";
    default:
      return "bg-[var(--surface-hover)]";
  }
}

function renderSlidePreview(id: (typeof SPOTLIGHT_SLIDES)[number]["id"]) {
  switch (id) {
    case "agenda":
      return (
        <div className="space-y-2.5">
          {/* Authentic Tarefas de hoje progress bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[var(--text-secondary)]">
                Progresso do dia
              </span>
              <span className="font-display font-bold text-[var(--text-primary)] tabular-nums">
                3/5 ·{" "}
                <span className="text-[var(--accent-lime-text)]">60%</span>
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
              <div className="h-full w-[60%] rounded-full bg-[var(--accent-lime-fill)]" />
            </div>
          </div>

          <div className="space-y-1.5">
            {[
              {
                time: "08:30",
                label: "Gravar vídeo de rotina semanal",
                tag: "Criador",
                tagClass: TASK_TAG_COLOR_CLASSES.purple.badge,
                done: true,
              },
              {
                time: "11:00",
                label: "Treino de força + 2.5L água",
                tag: "Saúde",
                tagClass: TASK_TAG_COLOR_CLASSES.emerald.badge,
                done: true,
              },
              {
                time: "16:00",
                label: "Revisar metas e backlog da semana",
                tag: "Foco",
                tagClass: TASK_TAG_COLOR_CLASSES.lime.badge,
                done: false,
              },
            ].map((task) => (
              <div
                key={task.label}
                className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-[var(--surface-subtle)] px-2.5 py-1.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                      task.done
                        ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-fill)] text-[#09090B]"
                        : "border-[var(--border-strong)]"
                    }`}
                  >
                    {task.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                  </span>
                  <span className="text-[10px] font-display font-semibold text-[var(--text-muted)] tabular-nums shrink-0">
                    {task.time}
                  </span>
                  <span
                    className={`text-xs truncate ${
                      task.done
                        ? "line-through text-[var(--text-muted)]"
                        : "font-medium text-[var(--text-primary)]"
                    }`}
                  >
                    {task.label}
                  </span>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${task.tagClass}`}
                >
                  {task.tag}
                </span>
              </div>
            ))}
          </div>
        </div>
      );

    case "habits":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-2.5 py-1 text-[11px] font-display font-bold text-[var(--text-primary)] tabular-nums">
              <Flame className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
              13 dias
            </span>
            <span className="text-[11px] font-display font-semibold text-[var(--accent-lime-text)] tabular-nums">
              91% na semana
            </span>
          </div>

          <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-[var(--surface-subtle)] p-3 space-y-2">
            <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1">
              {ANNUAL_HEATMAP_PREVIEW.flatMap((row, rIdx) =>
                row.map((val, cIdx) => (
                  <span
                    key={`${rIdx}-${cIdx}`}
                    className={`aspect-square rounded-[3px] ${getHeatLevelClass(val)}`}
                  />
                ))
              )}
            </div>
            <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
              <span>Menos</span>
              <div className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-[2px] bg-[var(--surface-hover)]" />
                <span className="h-2 w-2 rounded-[2px] bg-[var(--accent-purple)]/45" />
                <span className="h-2 w-2 rounded-[2px] bg-[var(--accent-lime-fill)]/55" />
                <span className="h-2 w-2 rounded-[2px] bg-[var(--accent-lime-fill)]" />
              </div>
              <span>Mais</span>
            </div>
          </div>
        </div>
      );

    case "content":
      return (
        <div className="grid grid-cols-2 gap-2">
          {[
            {
              stage: "Ideia",
              title: "Setup minimalista 2027",
              platform: "threads" as const,
            },
            {
              stage: "Roteiro",
              title: "Semana organizada em 15m",
              platform: "instagram" as const,
            },
            {
              stage: "Produção",
              title: "Tour pelo painel completo",
              platform: "youtube" as const,
            },
            {
              stage: "Agendado",
              title: "3 hábitos de consistência",
              platform: "tiktok" as const,
            },
          ].map((card) => (
            <div
              key={card.stage}
              className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-[var(--surface-subtle)] p-2.5 flex flex-col justify-between gap-1.5"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-display font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {card.stage}
                </span>
                <SocialPlatformBadge platform={card.platform} compact />
              </div>
              <p className="text-[11px] font-medium text-[var(--text-primary)] leading-snug truncate">
                {card.title}
              </p>
            </div>
          ))}
        </div>
      );

    case "sync":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <span className="relative inline-flex items-center">
                <Cloud className="h-3.5 w-3.5" />
                <Check className="h-2 w-2 -ml-1.5 mt-1 stroke-[3]" />
              </span>
              Sincronizado na nuvem
            </span>
            <span className="text-[11px] font-display font-medium text-[var(--text-muted)]">
              Tempo real
            </span>
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-[var(--surface-subtle)] p-3.5">
            <div className="rounded-lg border border-black/[0.08] dark:border-white/[0.08] bg-[var(--surface-glass-strong)] p-2.5 text-center">
              <Monitor className="h-4 w-4 mx-auto text-[var(--text-primary)]" />
              <p className="mt-1.5 font-display text-xs font-semibold text-[var(--text-primary)]">
                Computador
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">
                Desktop
              </p>
            </div>

            <div className="flex items-center gap-1">
              <span className="h-px w-4 bg-[var(--accent-lime-border)]" />
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--accent-lime-fill)] opacity-60 animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--accent-lime-fill)]" />
              </span>
              <span className="h-px w-4 bg-[var(--accent-purple-border)]" />
            </div>

            <div className="rounded-lg border border-black/[0.08] dark:border-white/[0.08] bg-[var(--surface-glass-strong)] p-2.5 text-center">
              <Smartphone className="h-4 w-4 mx-auto text-[var(--text-primary)]" />
              <p className="mt-1.5 font-display text-xs font-semibold text-[var(--text-primary)]">
                Celular
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">Mobile</p>
            </div>
          </div>
        </div>
      );
  }
}

export function HeroSpotlightCard() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SPOTLIGHT_SLIDES.length);
    }, 3400);
    return () => {
      window.clearInterval(timer);
    };
  }, [isPaused]);

  const activeSlide = SPOTLIGHT_SLIDES[activeIndex];
  const formattedCounter = `0${activeIndex + 1}/0${SPOTLIGHT_SLIDES.length}`;

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsPaused(false);
        }
      }}
      className="relative rounded-3xl border border-black/[0.08] dark:border-white/[0.09] bg-[var(--surface-glass)] p-4 sm:p-6 overflow-hidden shadow-2xl"
    >
      {/* Fluid GPU Silk Waves framing the floating card */}
      <FluidSilkBackdrop variant="card" />

      {/* Floating Frosted Specular Card */}
      <div className="relative z-10 rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/88 dark:bg-[#0B0B10]/85 backdrop-blur-xl shadow-[0_24px_48px_-24px_rgba(0,0,0,0.6)] overflow-hidden">
        {/* Illuminated specular top rim highlight */}
        <div
          aria-hidden="true"
          className="h-px w-full bg-gradient-to-r from-transparent via-black/20 dark:via-white/35 to-transparent"
        />

        <div className="p-4 sm:p-5">
          {/* Synchronized Top Header: Active Eyebrow + Counter */}
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/[0.08] dark:border-white/[0.08]">
            <span className="text-[11px] font-display font-semibold uppercase tracking-wider text-[var(--accent-lime-text)] truncate">
              {activeSlide.eyebrow}
            </span>
            <span className="shrink-0 font-display text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
              {formattedCounter}
            </span>
          </div>

          {/* Overlapping Crossfade Stage (ZERO mode="wait" black frame gap!) */}
          <div className="relative h-[268px] sm:h-[278px] overflow-hidden mt-3.5">
            <AnimatePresence initial={false}>
              <motion.div
                key={activeSlide.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 flex flex-col justify-between"
              >
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                    {activeSlide.title}
                  </h2>
                  <p className="mt-1 text-xs sm:text-[13px] leading-relaxed text-[var(--text-secondary)]">
                    {activeSlide.summary}
                  </p>
                </div>

                <div className="pt-2">{renderSlidePreview(activeSlide.id)}</div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Bottom Clickable Synchronized Progress Bars */}
          <div
            role="tablist"
            aria-label="Destaques do Creative Life"
            className="mt-4 pt-3 border-t border-black/[0.08] dark:border-white/[0.08] grid grid-cols-4 gap-2"
          >
            {SPOTLIGHT_SLIDES.map((slide, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-label={slide.title}
                  onClick={() => setActiveIndex(idx)}
                  className="group py-1 cursor-pointer text-left"
                >
                  <span
                    className={`block h-1 w-full rounded-full transition-colors duration-300 ${
                      isSelected
                        ? "bg-[var(--accent-lime-fill)]"
                        : "bg-[var(--surface-hover)] group-hover:bg-[var(--border-strong)]"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
