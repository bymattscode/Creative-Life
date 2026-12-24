"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarDays,
  Check,
  Clapperboard,
  Cloud,
  Flame,
  Monitor,
  Smartphone,
} from "lucide-react";
import { FluidSilkBackdrop } from "@/components/landing/FluidSilkBackdrop";
import { SocialPlatformBadge } from "@/components/ui/SocialPlatformIcon";

const SPOTLIGHT_ITEMS = [
  {
    id: "agenda",
    kicker: "01 / Agenda & Backlog",
    title: "Dia claro, pendências sob controle",
    summary:
      "Prioridades de hoje, rotina por blocos e backlog em 1 clique para nada se perder.",
  },
  {
    id: "habits",
    kicker: "02 / Mapa Anual de 365 Dias",
    title: "Consistência visível o ano inteiro",
    summary:
      "Check-in diário, meta de hidratação e sequência ativa no mapa de intensidade.",
  },
  {
    id: "content",
    kicker: "03 / Estúdio de Conteúdo",
    title: "Da ideia ao post publicado",
    summary:
      "Kanban arrastável com roteiros, formatos e canais integrados em um só painel.",
  },
  {
    id: "sync",
    kicker: "04 / Sincronização em Tempo Real",
    title: "PC e celular no mesmo ritmo",
    summary:
      "Alterações salvas automaticamente na nuvem com acesso rápido em qualquer tela.",
  },
] as const;

const MINI_HEATMAP: number[][] = [
  [1, 2, 3, 2, 1, 3, 3, 2, 2, 3, 3, 3],
  [2, 3, 2, 1, 2, 3, 2, 3, 3, 2, 3, 3],
  [1, 2, 3, 3, 2, 2, 3, 3, 2, 3, 2, 3],
  [2, 2, 2, 3, 3, 1, 2, 3, 3, 2, 3, 2],
  [1, 3, 3, 2, 2, 3, 3, 2, 3, 3, 3, 3],
];

function heatCellClass(level: number): string {
  switch (level) {
    case 3:
      return "bg-[var(--accent-lime-fill)]";
    case 2:
      return "bg-[var(--accent-lime-fill)]/55";
    case 1:
      return "bg-[var(--accent-purple)]/40";
    default:
      return "bg-[var(--surface-hover)]";
  }
}

function renderSpotlightVisual(id: (typeof SPOTLIGHT_ITEMS)[number]["id"]) {
  switch (id) {
    case "agenda":
      return (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
              <CalendarDays className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
              Hoje · 3 blocos prioritários
            </span>
            <span className="rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)]">
              Backlog +4
            </span>
          </div>
          {[
            { label: "Finalizar roteiro da semana", tag: "Criador", done: true },
            { label: "Bloco de foco profundo (90 min)", tag: "Foco", done: true },
            { label: "Revisar metas do trimestre", tag: "Pessoal", done: false },
          ].map((task) => (
            <div
              key={task.label}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border ${
                    task.done
                      ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-fill)] text-[#09090B]"
                      : "border-[var(--border-strong)]"
                  }`}
                >
                  {task.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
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
              <span className="shrink-0 rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                {task.tag}
              </span>
            </div>
          ))}
        </div>
      );

    case "habits":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-2.5 py-1 text-[11px] font-display font-bold text-[var(--text-primary)] tabular-nums">
              <Flame className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
              18 dias seguidos
            </span>
            <span className="text-[11px] font-semibold text-[var(--accent-lime-text)] tabular-nums">
              91% no mês
            </span>
          </div>
          <div className="rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3">
            <div className="grid grid-cols-12 gap-1.5">
              {MINI_HEATMAP.flatMap((row, rIdx) =>
                row.map((val, cIdx) => (
                  <span
                    key={`${rIdx}-${cIdx}`}
                    className={`aspect-square rounded-[4px] ${heatCellClass(val)}`}
                  />
                ))
              )}
            </div>
          </div>
        </div>
      );

    case "content":
      return (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
              <Clapperboard className="h-3.5 w-3.5 text-[var(--accent-purple-text)]" />
              Pipeline ativo
            </span>
            <span className="text-[11px] font-semibold text-[var(--text-primary)]">
              3 em andamento
            </span>
          </div>
          {[
            {
              stage: "Roteiro",
              title: "Sistema semanal em 15 minutos",
              platform: "instagram" as const,
            },
            {
              stage: "Produção",
              title: "Tour pelo painel de metas 2027",
              platform: "youtube" as const,
            },
            {
              stage: "Agendado",
              title: "Bastidores da minha rotina criativa",
              platform: "tiktok" as const,
            },
          ].map((item) => (
            <div
              key={item.title}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-2"
            >
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {item.stage}
                </p>
                <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                  {item.title}
                </p>
              </div>
              <div className="shrink-0">
                <SocialPlatformBadge platform={item.platform} />
              </div>
            </div>
          ))}
        </div>
      );

    case "sync":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <Cloud className="h-3.5 w-3.5" />
              Sincronizado na nuvem
            </span>
            <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
              &lt; 1s
            </span>
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3.5">
            <div className="rounded-lg border border-[var(--border-glass)] bg-[var(--surface-glass)] p-2.5 text-center">
              <Monitor className="h-4 w-4 mx-auto text-[var(--text-primary)]" />
              <p className="mt-1.5 font-display text-xs font-semibold text-[var(--text-primary)]">
                Desktop
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">
                Painel completo
              </p>
            </div>
            <div className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-lime-fill)]" />
              <span className="h-px w-6 bg-[var(--accent-lime-border)]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-purple)]" />
            </div>
            <div className="rounded-lg border border-[var(--border-glass)] bg-[var(--surface-glass)] p-2.5 text-center">
              <Smartphone className="h-4 w-4 mx-auto text-[var(--text-primary)]" />
              <p className="mt-1.5 font-display text-xs font-semibold text-[var(--text-primary)]">
                Celular PWA
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">
                Check-in rápido
              </p>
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
      setActiveIndex((prev) => (prev + 1) % SPOTLIGHT_ITEMS.length);
    }, 3200);
    return () => {
      window.clearInterval(timer);
    };
  }, [isPaused]);

  const current = SPOTLIGHT_ITEMS[activeIndex];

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
      {/* Fluid GPU Silk Waves inside the showcase frame */}
      <FluidSilkBackdrop variant="card" />

      {/* Floating Frosted Specular Card */}
      <div className="relative z-10 rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/85 dark:bg-[#0B0B10]/82 backdrop-blur-xl shadow-[0_24px_48px_-24px_rgba(0,0,0,0.6)] overflow-hidden">
        {/* Illuminated specular top rim highlight */}
        <div
          aria-hidden="true"
          className="h-px w-full bg-gradient-to-r from-transparent via-black/20 dark:via-white/35 to-transparent"
        />

        <div className="p-4 sm:p-5 min-h-[280px] sm:min-h-[296px] flex flex-col justify-between">
          <AnimatePresence mode="wait">
            <motion.div
              key={current.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              <div>
                <p className="text-[11px] font-display font-semibold uppercase tracking-wider text-[var(--accent-lime-text)]">
                  {current.kicker}
                </p>
                <h2 className="mt-1 font-display text-lg sm:text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                  {current.title}
                </h2>
                <p className="mt-1 text-xs sm:text-[13px] leading-relaxed text-[var(--text-secondary)]">
                  {current.summary}
                </p>
              </div>

              <div>{renderSpotlightVisual(current.id)}</div>
            </motion.div>
          </AnimatePresence>

          {/* Interactive Progress Dots */}
          <div className="mt-4 pt-3 border-t border-[var(--border-glass)] flex items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Destaques do Creative Life"
              className="flex items-center gap-1.5"
            >
              {SPOTLIGHT_ITEMS.map((item, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={item.title}
                    onClick={() => setActiveIndex(idx)}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      isSelected
                        ? "w-7 bg-[var(--accent-lime-fill)]"
                        : "w-2 bg-[var(--border-strong)] hover:bg-[var(--text-secondary)]"
                    }`}
                  />
                );
              })}
            </div>

            <span className="text-[11px] font-display font-medium text-[var(--text-muted)] tabular-nums">
              0{activeIndex + 1} / 0{SPOTLIGHT_ITEMS.length}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
