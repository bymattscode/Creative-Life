"use client";

import React, { useCallback, useRef, useState } from "react";
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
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
import {
  ScrollCardReveal,
  ScrollHeadingReveal,
} from "@/components/landing/ScrollChoreography";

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
    label: "Conteúdo",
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

const HYSTERESIS_DEADZONE = 0.14;

function renderFlowPreview(id: string) {
  switch (id) {
    case "agenda":
      return (
        <div className="space-y-2">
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
            {
              time: "11:00",
              title: "Revisão de entregáveis da semana",
              done: true,
            },
            { time: "16:00", title: "Organizar backlog de ideias", done: false },
          ].map((row) => (
            <div
              key={row.title}
              className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-[var(--surface-glass)] px-3 py-1.5"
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
        <div className="space-y-2.5">
          <div className="flex items-center justify-between rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-[var(--surface-glass)] p-2.5">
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
                className={`rounded-xl border px-2.5 py-1.5 text-center text-xs font-medium ${
                  habit.done
                    ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                    : "border-black/[0.08] dark:border-white/[0.08] bg-[var(--surface-glass)] text-[var(--text-secondary)]"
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
        <div className="space-y-2.5">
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
            <div className="rounded-lg border border-black/[0.08] dark:border-white/[0.08] bg-[var(--surface-glass)] px-2.5 py-1.5 text-[var(--text-primary)]">
              39 / 52 publicados
            </div>
            <div className="rounded-lg border border-black/[0.08] dark:border-white/[0.08] bg-[var(--surface-glass)] px-2.5 py-1.5 text-[var(--text-secondary)]">
              3 de 4 marcos concluídos
            </div>
          </div>
        </div>
      );

    case "reading":
      return (
        <div className="space-y-2.5">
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
        <div className="space-y-2">
          <div className="flex items-center justify-between border-b border-black/[0.08] dark:border-white/[0.08] pb-2">
            <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
              Planejamento de Q3
            </span>
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--text-muted)]">
              <span className="rounded border border-black/[0.08] dark:border-white/[0.08] px-1.5 py-0.5">
                H2
              </span>
              <span className="rounded border border-black/[0.08] dark:border-white/[0.08] px-1.5 py-0.5">
                B
              </span>
              <span className="rounded border border-black/[0.08] dark:border-white/[0.08] px-1.5 py-0.5">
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
              className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-[var(--surface-glass)] p-3 space-y-1.5"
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

function ModuleStageContent({ item }: { item: FlowModule }) {
  const Icon = item.icon;

  return (
    <div className="flex flex-col justify-between h-full gap-4">
      <div className="space-y-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]">
            <Icon className="h-4 w-4" />
          </span>
          <span className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--accent-lime-text)] truncate">
            {item.label}
          </span>
        </div>

        <div>
          <h3 className="font-display text-lg xl:text-2xl font-semibold tracking-tight leading-snug text-[var(--text-primary)]">
            {item.headline}
          </h3>
          <p className="mt-1.5 text-xs xl:text-sm leading-relaxed text-[var(--text-secondary)]">
            {item.description}
          </p>

          <ul className="mt-3 space-y-1.5">
            {item.benefits.map((benefit) => (
              <li
                key={benefit}
                className="flex items-start gap-2 text-xs xl:text-sm text-[var(--text-primary)]"
              >
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--accent-lime-text)]">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
                <span>{benefit}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-[var(--surface-subtle)] p-3.5">
        {renderFlowPreview(item.id)}
      </div>
    </div>
  );
}

export function WorkflowSelector() {
  const [activeIndex, setActiveIndex] = useState(0);
  const runwayRef = useRef<HTMLDivElement>(null);
  const activeIndexRef = useRef(0);
  const clickLockUntilRef = useRef(0);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: runwayRef,
    offset: ["start start", "end end"],
  });

  const chapterProgressScaleX = useTransform(
    scrollYProgress,
    [0, 1],
    [1 / FLOW_MODULES.length, 1]
  );

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (Date.now() < clickLockUntilRef.current) {
      return;
    }

    const pos = Math.max(
      0,
      Math.min(FLOW_MODULES.length - 0.001, latest * FLOW_MODULES.length)
    );
    const curr = activeIndexRef.current;
    const rawBand = Math.floor(pos);

    let next = curr;
    if (rawBand > curr) {
      if (rawBand > curr + 1 || pos >= curr + 1 + HYSTERESIS_DEADZONE) {
        next = rawBand;
      }
    } else if (rawBand < curr) {
      if (rawBand < curr - 1 || pos <= curr - HYSTERESIS_DEADZONE) {
        next = rawBand;
      }
    }

    if (next !== curr) {
      activeIndexRef.current = next;
      setActiveIndex(next);
    }
  });

  const handleSelectChapter = useCallback((index: number) => {
    clickLockUntilRef.current = Date.now() + 550;
    activeIndexRef.current = index;
    setActiveIndex(index);

    const runway = runwayRef.current;
    if (!runway || typeof window === "undefined") return;

    const runwayTop = runway.getBoundingClientRect().top + window.scrollY;
    const scrollableDistance = Math.max(
      1,
      runway.offsetHeight - window.innerHeight
    );
    const targetProgress = (index + 0.5) / FLOW_MODULES.length;

    window.scrollTo({
      top: Math.max(0, runwayTop + targetProgress * scrollableDistance),
      behavior: "smooth",
    });
  }, []);

  const activeModule = FLOW_MODULES[activeIndex] ?? FLOW_MODULES[0];

  return (
    <section id="recursos" className="scroll-mt-24 mt-16 sm:mt-20 text-left">
      {/* Desktop Scrollytelling Runway (Single Source of Truth, Mounted Stack, 1366x768 Fit) */}
      <div ref={runwayRef} className="hidden lg:block relative min-h-[380vh]">
        <div className="sticky top-20 py-3 min-h-[calc(100vh-5.5rem)] flex items-center">
          <div className="w-full grid grid-cols-[0.82fr_1.18fr] gap-8 xl:gap-10 items-stretch">
            {/* Left Column: Compact Header + Progress + Single-Active CSS List */}
            <div className="flex flex-col justify-between h-full">
              <div>
                <p className="text-xs font-display font-semibold uppercase tracking-[0.14em] text-[var(--accent-lime-text)]">
                  Fluxo integrado
                </p>
                <h2 className="mt-2 font-display text-2xl xl:text-[32px] font-medium tracking-[-0.03em] leading-[1.1] text-[var(--text-primary)]">
                  Explore cada módulo no seu{" "}
                  <span className="italic font-normal text-[var(--accent-lime-text)]">
                    próprio ritmo.
                  </span>
                </h2>
                <p className="mt-2 text-xs xl:text-sm leading-relaxed text-[var(--text-secondary)]">
                  Role para avançar pelos capítulos ou selecione qualquer módulo
                  para visualizar o fluxo em detalhes.
                </p>

                {/* Chapter Progress Indicator */}
                <div className="mt-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-display font-semibold text-[var(--text-primary)]">
                      {activeModule.label}
                    </span>
                  </div>
                  <div
                    aria-hidden="true"
                    className="h-[2px] w-full overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.08]"
                  >
                    <motion.div
                      style={{
                        scaleX: prefersReducedMotion
                          ? (activeIndex + 1) / FLOW_MODULES.length
                          : chapterProgressScaleX,
                      }}
                      className="h-full w-full origin-left bg-[var(--accent-lime-fill)] will-change-transform"
                    />
                  </div>
                </div>
              </div>

              {/* 6 Clickable Chapter Buttons (Pure CSS Indicator, Zero layoutId Ghosts) */}
              <div
                role="tablist"
                aria-label="Seletor de módulos do Creative Life"
                className="mt-4 rounded-3xl border border-black/[0.08] dark:border-white/[0.08] bg-white/80 dark:bg-[#0B0B10]/80 backdrop-blur-xl p-1.5 flex flex-col gap-0.5"
              >
                {FLOW_MODULES.map((item, idx) => {
                  const Icon = item.icon;
                  const isSelected = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => handleSelectChapter(idx)}
                      className={`relative w-full flex items-center gap-3 rounded-2xl px-3.5 py-2 text-left transition-colors duration-200 cursor-pointer ${
                        isSelected
                          ? "bg-[var(--surface-hover)] text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute left-1.5 top-2 bottom-2 w-1 rounded-full bg-[var(--accent-lime-fill)] transition-opacity duration-200 ${
                          isSelected ? "opacity-100" : "opacity-0"
                        }`}
                      />
                      <span className="flex items-center gap-2.5 min-w-0 ml-1">
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-colors duration-200 ${
                            isSelected
                              ? "text-[var(--accent-lime-text)]"
                              : "text-[var(--text-muted)]"
                          }`}
                        />
                        <span className="font-display text-sm font-semibold truncate">
                          {item.label}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Permanently Mounted [grid-area:1/1] Stack (Zero Flash!) */}
            <div className="relative h-full overflow-hidden rounded-3xl border border-black/[0.08] dark:border-white/[0.08] bg-white/90 dark:bg-[#0B0B10]/90 backdrop-blur-xl shadow-2xl flex flex-col">
              <div
                aria-hidden="true"
                className="shrink-0 h-px w-full bg-gradient-to-r from-transparent via-black/15 dark:via-white/25 to-transparent"
              />

              <div className="grid w-full flex-1">
                {FLOW_MODULES.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <div
                      key={item.id}
                      role="tabpanel"
                      aria-hidden={!isActive}
                      inert={!isActive || undefined}
                      className={`[grid-area:1/1] p-5 xl:p-6 transition-[opacity,transform] duration-300 ease-out will-change-[opacity,transform] ${
                        isActive
                          ? "opacity-100 translate-y-0 z-10 pointer-events-auto"
                          : "opacity-0 translate-y-1.5 z-0 pointer-events-none"
                      }`}
                    >
                      <ModuleStageContent item={item} />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Clean Vertical List (NO sticky lock, crisp staggered reveals) */}
      <div className="lg:hidden">
        <ScrollHeadingReveal className="max-w-2xl">
          <p className="text-xs font-display font-semibold uppercase tracking-[0.14em] text-[var(--accent-lime-text)]">
            Fluxo integrado
          </p>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-medium tracking-[-0.03em] leading-[1.12] text-[var(--text-primary)]">
            Explore cada módulo no seu{" "}
            <span className="italic font-normal text-[var(--accent-lime-text)]">
              próprio ritmo.
            </span>
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            Cada etapa da sua rotina conectada em uma experiência leve e sem
            distrações.
          </p>
        </ScrollHeadingReveal>

        <div className="mt-6 space-y-4">
          {FLOW_MODULES.map((item, index) => (
            <ScrollCardReveal key={item.id} index={index}>
              <article className="rounded-3xl border border-black/[0.08] dark:border-white/[0.08] bg-white/90 dark:bg-[#0B0B10]/90 backdrop-blur-xl p-5 sm:p-6 shadow-xl">
                <ModuleStageContent item={item} />
              </article>
            </ScrollCardReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
