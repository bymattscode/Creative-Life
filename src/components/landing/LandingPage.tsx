"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clapperboard,
  Cloud,
  FileText,
  Monitor,
  Moon,
  Smartphone,
  Sparkles,
  Sun,
  Target,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { GlassCard } from "@/components/ui/GlassCard";
import { InteractiveSandbox } from "@/components/landing/InteractiveSandbox";

interface LandingPageProps {
  onOpenAuth: (mode: "login" | "signup") => void;
}

const MODULE_SHOWCASE = [
  {
    id: "agenda",
    title: "Agenda & Backlog",
    description:
      "Visões de Hoje, Semana e Mês com modal detalhado estilo Trello, checklists e recorrência flexível.",
    icon: CalendarDays,
    accent: "lime" as const,
  },
  {
    id: "habits",
    title: "Hábitos com Mapa Anual",
    description:
      "Check-in diário rápido, meta de hidratação e mapa visual de consistência ao longo dos 365 dias.",
    icon: CheckCircle2,
    accent: "purple" as const,
  },
  {
    id: "goals",
    title: "Metas 2027",
    description:
      "Gráfico de Radar por área da vida, progresso em tempo real e marcos práticos para sair do papel.",
    icon: Target,
    accent: "lime" as const,
  },
  {
    id: "reading",
    title: "Leituras",
    description:
      "Estante ativa, meta anual de livros, calculadora de páginas por dia e acervo de citações favoritas.",
    icon: BookOpen,
    accent: "purple" as const,
  },
  {
    id: "notes",
    title: "Notas limpas",
    description:
      "Folha de escrita estilo Notion com formatação WYSIWYG limpa, tags organizadas, fixação e checklists.",
    icon: FileText,
    accent: "lime" as const,
  },
  {
    id: "content",
    title: "Estúdio de Conteúdo (Kanban)",
    description:
      "Pipeline Drag & Drop de ideias a publicações para Instagram, TikTok, YouTube, LinkedIn, X e Threads.",
    icon: Clapperboard,
    accent: "purple" as const,
  },
];

export function LandingPage({ onOpenAuth }: LandingPageProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="relative z-10 min-h-dvh flex flex-col">
      {/* Floating Glass Top Bar */}
      <header className="sticky top-0 z-40 px-4 sm:px-6 pt-3 sm:pt-4">
        <div className="mx-auto w-full max-w-6xl">
          <div className="w-full h-[54px] flex items-center justify-between gap-2 sm:gap-3 rounded-full bg-white/65 dark:bg-[#0B0C12]/55 backdrop-blur-2xl backdrop-saturate-150 border border-black/[0.08] dark:border-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_10px_28px_rgba(15,23,42,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_12px_32px_rgba(0,0,0,0.45)] px-3 sm:px-4">
            <BrandLogo />

            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Alternar modo claro e escuro"
                title={
                  theme === "dark"
                    ? "Mudar para modo claro"
                    : "Mudar para modo escuro"
                }
                className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => onOpenAuth("login")}
                className="rounded-full px-2.5 sm:px-4 py-1.5 text-xs sm:text-sm font-display font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] cursor-pointer whitespace-nowrap"
              >
                Entrar
              </button>

              <button
                type="button"
                onClick={() => onOpenAuth("signup")}
                className="rounded-full bg-[#B8FF00] hover:bg-[#c5ff29] px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-display font-semibold text-[#09090B] lime-glow transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
              >
                Criar conta
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-12 sm:pt-16 pb-16 sm:pb-24">
        {/* Hero Section */}
        <section className="flex flex-col items-center text-center">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32 }}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-purple-text)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
            <span>Sistema operacional pessoal</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, delay: 0.04 }}
            className="mt-5 max-w-3xl font-display text-3xl sm:text-5xl lg:text-[54px] font-bold tracking-tight leading-[1.08] text-[var(--text-primary)]"
          >
            Sua rotina, hábitos e criação de conteúdo em um único lugar.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, delay: 0.08 }}
            className="mt-4 max-w-2xl text-sm sm:text-base lg:text-lg leading-relaxed text-[var(--text-secondary)]"
          >
            Ganhe clareza diária, acompanhe sua consistência ao longo do ano e
            mantenha tudo sincronizado em tempo real no computador e no celular.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, delay: 0.1 }}
            className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto"
          >
            <button
              type="button"
              onClick={() => onOpenAuth("signup")}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B8FF00] hover:bg-[#c5ff29] active:scale-[0.99] px-6 py-3 font-display text-sm font-semibold text-[#09090B] lime-glow transition-all cursor-pointer"
            >
              <span>Começar gratuitamente</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => onOpenAuth("login")}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-glass)] hover:bg-[var(--surface-hover)] backdrop-blur-xl px-6 py-3 font-display text-sm font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <span>Já tenho conta</span>
            </button>
          </motion.div>

          {/* Live 100% In-Memory Interactive Sandbox Simulator */}
          <InteractiveSandbox onOpenAuth={onOpenAuth} />
        </section>

        {/* Module Showcase Grid */}
        <section className="mt-20 sm:mt-24">
          <div className="max-w-2xl">
            <span className="text-xs font-display font-semibold uppercase tracking-wider text-[var(--accent-lime-text)]">
              Módulos integrados
            </span>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Tudo o que sustenta seu foco, sem trocar de ferramenta.
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
              Ative apenas os módulos que fazem sentido para a sua fase atual e
              personalize metas, hábitos e tags do seu jeito.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {MODULE_SHOWCASE.map((item) => {
              const Icon = item.icon;
              const isLime = item.accent === "lime";
              return (
                <GlassCard key={item.id} padding="md" className="h-full">
                  <div className="flex flex-col h-full">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                        isLime
                          ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                          : "border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 font-display text-base font-bold text-[var(--text-primary)]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {item.description}
                    </p>
                  </div>
                </GlassCard>
              );
            })}
          </div>

          {/* Cloud Sync Highlight Banner */}
          <GlassCard
            interactive={false}
            padding="lg"
            className="mt-6 border-[var(--accent-purple-border)]"
          >
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-lime-text)]">
                  <Cloud className="h-3.5 w-3.5" />
                  <span>Sincronização na nuvem (PC e celular)</span>
                </div>
                <h3 className="mt-3 font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  Comece no computador e continue do celular sem perder um
                  check-in.
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Entre com Google ou e-mail, alterne entre modo escuro e claro
                  quando quiser e instale o Creative Life na tela inicial como
                  PWA.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
                <div className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-3 text-center">
                  <Monitor className="h-4 w-4 mx-auto text-[var(--accent-lime-text)]" />
                  <p className="mt-1.5 font-display text-xs font-semibold text-[var(--text-primary)]">
                    Desktop
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Painel amplo
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-3 text-center">
                  <Smartphone className="h-4 w-4 mx-auto text-[var(--accent-purple-text)]" />
                  <p className="mt-1.5 font-display text-xs font-semibold text-[var(--text-primary)]">
                    Mobile PWA
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Instalável
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-3 text-center">
                  <Moon className="h-4 w-4 mx-auto text-[var(--accent-lime-text)]" />
                  <p className="mt-1.5 font-display text-xs font-semibold text-[var(--text-primary)]">
                    2 Temas
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Escuro e Claro
                  </p>
                </div>
              </div>
            </div>
          </GlassCard>
        </section>

        {/* Final CTA Banner */}
        <section className="mt-16 sm:mt-20">
          <GlassCard interactive={false} padding="lg">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="max-w-xl">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  Pronto para construir uma rotina com clareza real?
                </h2>
                <p className="mt-2 text-sm sm:text-base text-[var(--text-secondary)]">
                  Crie sua conta em segundos e configure seus módulos e hábitos
                  no onboarding guiado.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAuth("signup")}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B8FF00] hover:bg-[#c5ff29] active:scale-[0.99] px-6 py-3 font-display text-sm font-semibold text-[#09090B] lime-glow transition-all cursor-pointer whitespace-nowrap"
                >
                  <span>Começar gratuitamente</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth("login")}
                  className="inline-flex items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] px-5 py-3 font-display text-sm font-semibold text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Entrar
                </button>
              </div>
            </div>
          </GlassCard>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-[var(--border-glass)] py-6 px-4 sm:px-6">
        <div className="mx-auto w-full max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
          <BrandLogo />
          <p>Creative Life · Clareza diária, consistência anual e criação.</p>
        </div>
      </footer>
    </div>
  );
}
