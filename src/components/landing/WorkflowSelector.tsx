"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Clapperboard,
  Droplets,
  FileText,
  Target,
} from "lucide-react";
import { SocialPlatformBadge } from "@/components/ui/SocialPlatformIcon";

interface FlowModule {
  id: string;
  label: string;
  headline: string;
  description: string;
  benefits: [string, string, string];
  icon: React.ComponentType<{ className?: string }>;
}

const FLOW_MODULES: FlowModule[] = [
  {
    id: "agenda",
    label: "Agenda & Backlog",
    headline: "Planeje o dia sem perder o horizonte da semana.",
    description:
      "Alterne entre Hoje, Semana, Mês e Caixa de Entrada com tarefas detalhadas, checklists e recorrência flexível.",
    benefits: [
      "Reagende pendências para amanhã em 1 clique",
      "Blocos de rotina fixa separados das tarefas pontuais",
      "Etiquetas coloridas personalizadas para cada área",
    ],
    icon: CalendarDays,
  },
  {
    id: "habits",
    label: "Hábitos & Consistência",
    headline: "Transforme metas diárias em disciplina visível.",
    description:
      "Registre hábitos booleanos ou quantitativos, acompanhe hidratação e veja seu mapa anual ganhar ritmo.",
    benefits: [
      "Check-in instantâneo com sequência atual e recorde",
      "Meta diária de água com atalhos +250ml e +500ml",
      "Grade semanal e visão de 365 dias no mesmo lugar",
    ],
    icon: CheckCircle2,
  },
  {
    id: "goals",
    label: "Metas 2027",
    headline: "Saia da intenção abstrata para marcos mensuráveis.",
    description:
      "Organize objetivos por Saúde, Estudos, Financeiro, Pessoal e Criador com radar comparativo e progresso automático.",
    benefits: [
      "Gráfico de Radar equilibrando todas as áreas da vida",
      "Marcos clicáveis que recalculam o percentual na hora",
      "Controle fino de progresso e prazos alvo",
    ],
    icon: Target,
  },
  {
    id: "reading",
    label: "Leituras",
    headline: "Leia com ritmo constante e guarde o que importa.",
    description:
      "Acompanhe livros em andamento, calcule páginas por dia para bater sua meta anual e salve citações marcantes.",
    benefits: [
      "Estante separada entre em leitura e concluídos",
      "Calculadora de ritmo diário para cumprir a meta anual",
      "Acervo pesquisável de citações com livro e página",
    ],
    icon: BookOpen,
  },
  {
    id: "notes",
    label: "Notas limpas",
    headline: "Escreva sem distração em uma folha estilo Notion.",
    description:
      "Capture ideias rápidas, roteiros e reflexões com formatação WYSIWYG limpa, tags e checklists embutidos.",
    benefits: [
      "Títulos, listas, citações e negrito sem sintaxe crua",
      "Busca instantânea e fixação das notas principais",
      "Checklists práticos anexados diretamente na nota",
    ],
    icon: FileText,
  },
  {
    id: "content",
    label: "Estúdio de Conteúdo",
    headline: "Seu pipeline criativo do gancho à publicação.",
    description:
      "Gerencie Reels, Shorts, YouTube, Carrosséis, Threads e Newsletters com Kanban Drag & Drop.",
    benefits: [
      "5 estágios claros: Ideia, Roteiro, Produção, Agendado e Postado",
      "Suporte nativo para 6 plataformas com filtros rápidos",
      "Gancho, roteiro completo e checklist dentro de cada card",
    ],
    icon: Clapperboard,
  },
];

function renderFlowPreview(id: string) {
  switch (id) {
    case "agenda":
      return (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-display font-semibold text-[var(--text-primary)]">
              Agenda de hoje
            </span>
            <span className="rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-lime-text)]">
              Recorrente · Seg a Sex
            </span>
          </div>
          {[
            { time: "08:30", title: "Bloco de escrita profunda", done: true },
            { time: "11:00", title: "Revisão de entregáveis da semana", done: true },
            { time: "16:00", title: "Organizar backlog de ideias", done: false },
          ].map((row) => (
            <div
              key={row.title}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-glass)] px-3 py-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-[11px] font-display font-semibold text-[var(--text-muted)] tabular-nums">
                  {row.time}
                </span>
                <span
                  className={`text-xs truncate ${
                    row.done
                      ? "line-through text-[var(--text-muted)]"
                      : "font-medium text-[var(--text-primary)]"
                  }`}
                >
                  {row.title}
                </span>
              </div>
              <span
                className={`h-4 w-4 shrink-0 rounded-md border flex items-center justify-center ${
                  row.done
                    ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-fill)] text-[#09090B]"
                    : "border-[var(--border-strong)]"
                }`}
              >
                {row.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
              </span>
            </div>
          ))}
        </div>
      );

    case "habits":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-[var(--border-glass)] bg-[var(--surface-glass)] p-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]">
                <Droplets className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-display font-semibold text-[var(--text-primary)]">
                  Hidratação diária
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  2.250ml / 2.500ml
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#B8FF00] px-2.5 py-1 text-[11px] font-display font-bold text-[#09090B] tabular-nums">
              +250ml
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { name: "Treino", done: true },
              { name: "Leitura", done: true },
              { name: "Meditação", done: false },
            ].map((habit) => (
              <div
                key={habit.name}
                className={`rounded-xl border px-2.5 py-2 text-center text-xs font-medium ${
                  habit.done
                    ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                    : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)]"
                }`}
              >
                {habit.name}
              </div>
            ))}
          </div>
        </div>
      );

    case "goals":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-display font-semibold uppercase tracking-wider text-[var(--accent-purple-text)]">
                Criador / Projetos
              </p>
              <p className="text-sm font-display font-semibold text-[var(--text-primary)]">
                Publicar 52 vídeos consistentes
              </p>
            </div>
            <span className="font-display text-lg font-bold text-[var(--accent-lime-text)] tabular-nums">
              75%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[var(--surface-hover)] overflow-hidden">
            <div className="h-full w-3/4 rounded-full bg-[var(--accent-lime-fill)]" />
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-lg border border-[var(--border-glass)] bg-[var(--surface-glass)] px-2.5 py-1.5 text-[var(--text-primary)]">
              39 / 52 publicados
            </div>
            <div className="rounded-lg border border-[var(--border-glass)] bg-[var(--surface-glass)] px-2.5 py-1.5 text-[var(--text-secondary)]">
              3 de 4 marcos concluídos
            </div>
          </div>
        </div>
      );

    case "reading":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-display font-semibold text-[var(--text-primary)]">
                Hábitos Atômicos
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                James Clear · Página 218 de 320
              </p>
            </div>
            <span className="font-display text-sm font-bold text-[var(--accent-lime-text)] tabular-nums">
              68%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--surface-hover)] overflow-hidden">
            <div className="h-full w-[68%] rounded-full bg-[var(--accent-lime-fill)]" />
          </div>
          <blockquote className="rounded-xl border-l-2 border-[var(--accent-purple)] bg-[var(--surface-glass)] px-3 py-2 text-xs italic text-[var(--text-secondary)]">
            &ldquo;Você não sobe ao nível das suas metas. Você cai ao nível dos
            seus sistemas.&rdquo;
          </blockquote>
        </div>
      );

    case "notes":
      return (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-2">
            <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
              Planejamento de Q3
            </span>
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--text-muted)]">
              <span className="rounded border border-[var(--border-glass)] px-1.5 py-0.5">
                H2
              </span>
              <span className="rounded border border-[var(--border-glass)] px-1.5 py-0.5">
                B
              </span>
              <span className="rounded border border-[var(--border-glass)] px-1.5 py-0.5">
                Lista
              </span>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Concentrar energia em 2 projetos principais, manter bloco criativo
            das 08h30 às 10h30 e revisar métricas toda sexta.
          </p>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple-text)]">
              #estratégia
            </span>
            <span className="rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-lime-text)]">
              #foco
            </span>
          </div>
        </div>
      );

    default:
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {[
            {
              stage: "Roteiro",
              title: "5 sistemas para criar sem burnout",
              platform: "youtube" as const,
            },
            {
              stage: "Agendado",
              title: "Checklist da minha manhã em 60s",
              platform: "instagram" as const,
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-[var(--border-glass)] bg-[var(--surface-glass)] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-display font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {item.stage}
                </span>
                <SocialPlatformBadge platform={item.platform} />
              </div>
              <p className="text-xs font-medium text-[var(--text-primary)] leading-snug">
                {item.title}
              </p>
            </div>
          ))}
        </div>
      );
  }
}

export function WorkflowSelector() {
  const [activeId, setActiveId] = useState<string>(FLOW_MODULES[0].id);

  const activeModule =
    FLOW_MODULES.find((item) => item.id === activeId) ?? FLOW_MODULES[0];

  return (
    <section id="recursos" className="scroll-mt-24 mt-24 sm:mt-32 text-left">
      <div className="max-w-2xl">
        <p className="text-xs font-display font-semibold uppercase tracking-[0.14em] text-[var(--accent-lime-text)]">
          Fluxo integrado
        </p>
        <h2 className="mt-2.5 font-display text-2xl sm:text-4xl font-medium tracking-[-0.03em] leading-[1.12] text-[var(--text-primary)]">
          Explore cada módulo no seu{" "}
          <span className="italic font-normal text-[var(--accent-lime-text)]">
            próprio ritmo.
          </span>
        </h2>
      </div>

      <div className="mt-8 sm:mt-10 grid grid-cols-1 lg:grid-cols-[0.88fr_1.12fr] gap-5 lg:gap-6 items-stretch">
        {/* Left: Vertical Module Selector with Animated Neon Lime Bar */}
        <div
          role="tablist"
          aria-label="Seletor de módulos do Creative Life"
          className="rounded-3xl border border-black/[0.08] dark:border-white/[0.08] bg-white/80 dark:bg-[#0B0B10]/80 backdrop-blur-xl p-2 sm:p-3 flex flex-col justify-between gap-1"
        >
          {FLOW_MODULES.map((item) => {
            const Icon = item.icon;
            const isSelected = item.id === activeModule.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveId(item.id)}
                className={`relative w-full flex items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-[var(--surface-hover)] text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="landingFlowIndicator"
                    transition={{ type: "spring", stiffness: 460, damping: 34 }}
                    className="absolute left-1.5 top-2.5 bottom-2.5 w-1 rounded-full bg-[var(--accent-lime-fill)]"
                  />
                )}
                <Icon
                  className={`h-4 w-4 shrink-0 ml-1 ${
                    isSelected
                      ? "text-[var(--accent-lime-text)]"
                      : "text-[var(--text-muted)]"
                  }`}
                />
                <span className="font-display text-sm font-semibold">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right: Dynamic Frosted Glass Stage */}
        <div className="rounded-3xl border border-black/[0.08] dark:border-white/[0.08] bg-white/80 dark:bg-[#0B0B10]/80 backdrop-blur-xl p-5 sm:p-7 flex flex-col justify-between">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeModule.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col justify-between h-full gap-6"
            >
              <div>
                <p className="text-[11px] font-display font-semibold uppercase tracking-wider text-[var(--accent-lime-text)]">
                  {activeModule.label}
                </p>
                <h3 className="mt-1.5 font-display text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                  {activeModule.headline}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {activeModule.description}
                </p>

                <ul className="mt-4 space-y-2">
                  {activeModule.benefits.map((benefit) => (
                    <li
                      key={benefit}
                      className="flex items-start gap-2 text-sm text-[var(--text-primary)]"
                    >
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--accent-lime-text)]">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-4">
                {renderFlowPreview(activeModule.id)}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
