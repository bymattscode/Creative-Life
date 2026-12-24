"use client";

import React from "react";
import {
  Check,
  Cloud,
  Flame,
  Monitor,
  Smartphone,
} from "lucide-react";
import { SocialPlatformBadge } from "@/components/ui/SocialPlatformIcon";
import {
  ScrollCardReveal,
  ScrollHeadingReveal,
} from "@/components/landing/ScrollChoreography";

// Deterministic 18x6 annual consistency matrix for pure SSR rendering
const BENTO_HEATMAP: number[][] = [
  [0, 1, 2, 3, 2, 1, 3, 3, 2, 1, 2, 3, 3, 2, 3, 3, 2, 3],
  [1, 2, 3, 2, 1, 2, 3, 2, 3, 2, 3, 2, 3, 3, 2, 3, 3, 3],
  [2, 1, 2, 3, 3, 2, 2, 3, 3, 3, 2, 1, 2, 3, 3, 2, 3, 3],
  [1, 2, 2, 2, 3, 3, 1, 2, 3, 2, 3, 3, 2, 2, 3, 3, 2, 3],
  [0, 1, 2, 3, 2, 2, 3, 3, 1, 2, 3, 3, 3, 2, 2, 3, 3, 2],
  [1, 2, 3, 2, 1, 3, 2, 2, 3, 3, 2, 2, 3, 3, 2, 2, 3, 3],
];

function bentoHeatClass(level: number): string {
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

const KANBAN_PREVIEW_CARDS = [
  {
    stage: "Roteiro",
    title: "Como estruturo minha semana criativa",
    platform: "instagram" as const,
  },
  {
    stage: "Produção",
    title: "Tour pelo meu sistema de metas 2027",
    platform: "youtube" as const,
  },
  {
    stage: "Agendado",
    title: "3 aprendizados de leituras da semana",
    platform: "tiktok" as const,
  },
];

export function LandingBentoGrid() {
  return (
    <section id="modulos" className="scroll-mt-24 mt-16 sm:mt-20 text-left">
      <ScrollHeadingReveal className="max-w-2xl">
        <p className="text-xs font-display font-semibold uppercase tracking-[0.14em] text-[var(--accent-lime-text)]">
          Arquitetura modular
        </p>
        <h2 className="mt-2.5 font-display text-2xl sm:text-4xl font-medium tracking-[-0.03em] leading-[1.12] text-[var(--text-primary)]">
          Cada detalhe desenhado para{" "}
          <span className="italic font-normal text-[var(--accent-lime-text)]">
            consistência real.
          </span>
        </h2>
        <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-[var(--text-secondary)]">
          Seis módulos independentes que conversam entre si, sem poluição visual
          e sem depender de planilhas soltas.
        </p>
      </ScrollHeadingReveal>

      <div className="mt-8 sm:mt-10 grid grid-cols-1 md:grid-cols-6 lg:grid-cols-12 gap-4">
        {/* Card 1: Habits & 365-Day Annual Heatmap */}
        <ScrollCardReveal
          index={0}
          className="md:col-span-6 lg:col-span-7 flex"
        >
          <article className="group w-full rounded-3xl border border-black/[0.08] dark:border-white/[0.08] bg-white/80 dark:bg-[#0B0B10]/80 backdrop-blur-xl p-5 sm:p-6 transition-all duration-300 hover:border-[var(--border-strong)] hover:-translate-y-0.5 flex flex-col justify-between gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-md">
                <p className="text-[11px] font-display font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Hábitos & Consistência
                </p>
                <h3 className="mt-1 font-display text-lg sm:text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                  Mapa anual de 365 dias
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Visualize sua constância diária, hidratação e metas pessoais
                  com leitura imediata da sua sequência ativa.
                </p>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-3 py-1 text-xs font-display font-bold text-[var(--text-primary)] tabular-nums">
                <Flame className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
                18 dias
              </span>
            </div>

            <div className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3.5 sm:p-4 transition-all duration-300 group-hover:border-[var(--accent-lime-border)]">
              <div className="flex items-center justify-between text-[11px] mb-2.5">
                <span className="text-[var(--text-secondary)] font-medium">
                  Últimos 4 meses
                </span>
                <span className="font-display font-semibold text-[var(--accent-lime-text)] tabular-nums">
                  91% na semana
                </span>
              </div>
              <div className="grid grid-cols-[repeat(18,minmax(0,1fr))] gap-1 sm:gap-1.5 transition-all duration-300 group-hover:brightness-110">
                {BENTO_HEATMAP.flatMap((row, rIdx) =>
                  row.map((val, cIdx) => (
                    <span
                      key={`${rIdx}-${cIdx}`}
                      className={`aspect-square rounded-[3px] sm:rounded-[4px] ${bentoHeatClass(val)}`}
                    />
                  ))
                )}
              </div>
            </div>
          </article>
        </ScrollCardReveal>

        {/* Card 2: Content Studio Kanban */}
        <ScrollCardReveal
          index={1}
          className="md:col-span-6 lg:col-span-5 flex"
        >
          <article className="group w-full rounded-3xl border border-black/[0.08] dark:border-white/[0.08] bg-white/80 dark:bg-[#0B0B10]/80 backdrop-blur-xl p-5 sm:p-6 transition-all duration-300 hover:border-[var(--border-strong)] hover:-translate-y-0.5 flex flex-col justify-between gap-5 overflow-hidden">
            <div>
              <p className="text-[11px] font-display font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Estúdio de Conteúdo
              </p>
              <h3 className="mt-1 font-display text-lg sm:text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                Kanban multicanal
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                Arraste ideias, roteiros e gravações entre colunas para 6 redes
                sociais com checklist de produção.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              {KANBAN_PREVIEW_CARDS.map((card) => (
                <div
                  key={card.title}
                  className="w-full rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-glass-strong)] p-3 shadow-sm transition-colors duration-200 hover:border-[var(--border-strong)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-display font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {card.stage}
                    </span>
                    <SocialPlatformBadge platform={card.platform} />
                  </div>
                  <p className="mt-1.5 text-xs font-medium text-[var(--text-primary)] truncate">
                    {card.title}
                  </p>
                </div>
              ))}
              <div className="flex items-center gap-1.5 pt-1">
                <SocialPlatformBadge platform="linkedin" compact />
                <SocialPlatformBadge platform="x" compact />
                <SocialPlatformBadge platform="threads" compact />
                <span className="text-[11px] text-[var(--text-muted)] ml-1">
                  +3 canais suportados
                </span>
              </div>
            </div>
          </article>
        </ScrollCardReveal>

        {/* Card 3: PC + Mobile Cloud Sync */}
        <ScrollCardReveal
          index={2}
          className="md:col-span-6 lg:col-span-5 flex"
        >
          <article className="group w-full rounded-3xl border border-black/[0.08] dark:border-white/[0.08] bg-white/80 dark:bg-[#0B0B10]/80 backdrop-blur-xl p-5 sm:p-6 transition-all duration-300 hover:border-[var(--border-strong)] hover:-translate-y-0.5 flex flex-col justify-between gap-5">
            <div>
              <p className="text-[11px] font-display font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Multi-dispositivo
              </p>
              <h3 className="mt-1 font-display text-lg sm:text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                Sincronização PC + Celular
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                Planeje no computador e faça check-ins pelo celular com estado
                atualizado automaticamente na nuvem.
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-4 space-y-4">
              <div className="flex items-center justify-center gap-3 sm:gap-4">
                {/* Desktop silhouette */}
                <div className="flex flex-col items-center">
                  <div className="w-24 sm:w-28 h-16 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-glass-strong)] p-2 flex flex-col justify-between">
                    <div className="flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-lime-fill)]" />
                      <span className="h-1 w-10 rounded-full bg-[var(--surface-hover)]" />
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <span className="h-6 rounded bg-[var(--accent-purple-soft)]" />
                      <span className="h-6 rounded bg-[var(--accent-lime-soft)]" />
                      <span className="h-6 rounded bg-[var(--surface-hover)]" />
                    </div>
                  </div>
                  <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                    <Monitor className="h-3 w-3" />
                    Desktop
                  </span>
                </div>

                {/* Glowing sync connector */}
                <div className="flex items-center gap-1.5 pb-4">
                  <span className="h-px w-6 sm:w-8 bg-gradient-to-r from-[var(--accent-purple)] to-[var(--accent-lime-fill)]" />
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--accent-lime-fill)] opacity-60 animate-ping" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--accent-lime-fill)]" />
                  </span>
                  <span className="h-px w-6 sm:w-8 bg-gradient-to-r from-[var(--accent-lime-fill)] to-[var(--accent-purple)]" />
                </div>

                {/* Mobile silhouette */}
                <div className="flex flex-col items-center">
                  <div className="w-11 h-16 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-glass-strong)] p-1.5 flex flex-col justify-between">
                    <span className="mx-auto h-1 w-4 rounded-full bg-[var(--surface-hover)]" />
                    <div className="space-y-1">
                      <span className="block h-2.5 rounded bg-[var(--accent-lime-soft)]" />
                      <span className="block h-2.5 rounded bg-[var(--accent-purple-soft)]" />
                    </div>
                    <span className="mx-auto h-1 w-3 rounded-full bg-[var(--accent-lime-fill)]" />
                  </div>
                  <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                    <Smartphone className="h-3 w-3" />
                    Celular
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <Cloud className="h-3.5 w-3.5" />
                  Sincronizado na nuvem
                </span>
              </div>
            </div>
          </article>
        </ScrollCardReveal>

        {/* Card 4: Agenda, Goals Radar, Reading & Notes */}
        <ScrollCardReveal
          index={3}
          className="md:col-span-6 lg:col-span-7 flex"
        >
          <article className="group w-full rounded-3xl border border-black/[0.08] dark:border-white/[0.08] bg-white/80 dark:bg-[#0B0B10]/80 backdrop-blur-xl p-5 sm:p-6 transition-all duration-300 hover:border-[var(--border-strong)] hover:-translate-y-0.5 flex flex-col justify-between gap-5">
            <div>
              <p className="text-[11px] font-display font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Clareza integral
              </p>
              <h3 className="mt-1 font-display text-lg sm:text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                Agenda, Metas, Leituras & Notas
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                Combine radar de metas de 2027, tarefas com checklists, estante
                de livros e folha de notas WYSIWYG limpa.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Mini 5-area Radar SVG */}
              <div className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3 flex flex-col items-center justify-between">
                <span className="self-start text-[10px] font-display font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Radar 2027
                </span>
                <svg
                  viewBox="0 0 120 110"
                  className="w-24 h-22 my-1"
                  aria-hidden="true"
                >
                  <polygon
                    points="60,12 106,45 88,98 32,98 14,45"
                    fill="none"
                    stroke="currentColor"
                    className="text-[var(--border-strong)]"
                    strokeWidth="1"
                  />
                  <polygon
                    points="60,30 88,50 77,82 43,82 32,50"
                    fill="none"
                    stroke="currentColor"
                    className="text-[var(--border-glass)]"
                    strokeWidth="1"
                  />
                  <polygon
                    points="60,20 96,48 80,90 40,86 24,52"
                    fill="var(--accent-lime-soft)"
                    stroke="var(--accent-lime-fill)"
                    strokeWidth="1.75"
                  />
                </svg>
                <span className="text-[11px] font-display font-semibold text-[var(--accent-lime-text)] tabular-nums">
                  72% médio
                </span>
              </div>

              {/* Trello-style task checklist */}
              <div className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3 flex flex-col justify-between gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-display font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Checklist
                  </span>
                  <span className="text-[10px] font-semibold text-[var(--text-primary)] tabular-nums">
                    2/3
                  </span>
                </div>
                <div className="space-y-1.5">
                  {[
                    { text: "Definir pauta semanal", done: true },
                    { text: "Revisar metas Q2", done: true },
                    { text: "Ler 25 páginas hoje", done: false },
                  ].map((item) => (
                    <div key={item.text} className="flex items-center gap-1.5">
                      <span
                        className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                          item.done
                            ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-fill)] text-[#09090B]"
                            : "border-[var(--border-strong)]"
                        }`}
                      >
                        {item.done && (
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        )}
                      </span>
                      <span
                        className={`text-[11px] truncate ${
                          item.done
                            ? "line-through text-[var(--text-muted)]"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        {item.text}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--surface-hover)] overflow-hidden">
                  <div className="h-full w-2/3 rounded-full bg-[var(--accent-lime-fill)]" />
                </div>
              </div>

              {/* Clean WYSIWYG note excerpt */}
              <div className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-display font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Nota limpa
                  </span>
                  <span className="rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent-purple-text)]">
                    Ideias
                  </span>
                </div>
                <div className="space-y-1">
                  <p className="font-display text-xs font-semibold text-[var(--text-primary)]">
                    Ritual de foco matinal
                  </p>
                  <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    1 bloco de criação antes de abrir mensagens. Menos volume,
                    mais intenção.
                  </p>
                </div>
                <span className="text-[10px] text-[var(--text-muted)]">
                  Salvo automaticamente
                </span>
              </div>
            </div>
          </article>
        </ScrollCardReveal>
      </div>
    </section>
  );
}
