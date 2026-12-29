"use client";

import React, { useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import { ArrowDownRight, ArrowRight, Moon, Sun } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useCookieConsent } from "@/context/CookieConsentContext";
import { captureUtmSourceFromUrl } from "@/lib/analytics/utm";
import { trackEvent, usePostHogReady } from "@/lib/analytics/events";
import {
  LEGAL_APP_NAME,
  LEGAL_CONTACT_EMAIL,
  LEGAL_OPERATOR_CITY,
  LEGAL_OPERATOR_NAME,
} from "@/config/legal";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { FluidSilkBackdrop } from "@/components/landing/FluidSilkBackdrop";
import { HeroSpotlightCard } from "@/components/landing/HeroSpotlightCard";
import { InteractiveSandbox } from "@/components/landing/InteractiveSandbox";
import { LandingBentoGrid } from "@/components/landing/LandingBentoGrid";
import { WorkflowSelector } from "@/components/landing/WorkflowSelector";
import {
  GlobalScrollProgress,
  ScrollCardReveal,
  ScrollHeadingReveal,
  ScrollStageReveal,
} from "@/components/landing/ScrollChoreography";

interface LandingPageProps {
  onOpenAuth: (mode: "login" | "signup") => void;
}

const NAV_LINKS = [
  { href: "#simulador", label: "Simulador" },
  { href: "#modulos", label: "Módulos" },
  { href: "#recursos", label: "Recursos" },
] as const;

const MARQUEE_WORDS = [
  "Agenda",
  "Hábitos",
  "Metas",
  "Leituras",
  "Notas",
  "Conteúdo",
  "Nuvem",
] as const;

function subscribeDesktopMedia(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia("(min-width: 1024px)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getDesktopSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(min-width: 1024px)").matches;
}

export function LandingPage({ onOpenAuth }: LandingPageProps) {
  const { theme, toggleTheme } = useTheme();
  const { openPreferences } = useCookieConsent();
  const isPostHogReady = usePostHogReady();
  const heroRef = useRef<HTMLElement>(null);
  const hasTrackedLandingRef = useRef(false);
  const prefersReducedMotion = useReducedMotion();
  const isDesktop = useSyncExternalStore(
    subscribeDesktopMedia,
    getDesktopSnapshot,
    () => false
  );

  useEffect(() => {
    const utmSource = captureUtmSourceFromUrl();
    if (!isPostHogReady || hasTrackedLandingRef.current) return;
    hasTrackedLandingRef.current = true;
    trackEvent("landing_viewed", utmSource ? { utm_source: utmSource } : undefined);
  }, [isPostHogReady]);

  const handleOpenAuth = (mode: "login" | "signup", source: string) => {
    trackEvent("auth_modal_opened", { mode, source });
    onOpenAuth(mode);
  };

  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });

  // Desktop-only lateral split scroll motion (zero horizontal overflow on mobile)
  const rightCardX = useTransform(heroScrollProgress, [0, 1], [0, 140]);
  const rightCardRotate = useTransform(heroScrollProgress, [0, 1], [0, 2]);
  const rightCardOpacity = useTransform(heroScrollProgress, [0, 1], [1, 0.25]);

  const leftCopyX = useTransform(heroScrollProgress, [0, 1], [0, -40]);
  const leftCopyOpacity = useTransform(heroScrollProgress, [0, 1], [1, 0.4]);

  const enableHeroLateral = isDesktop && !prefersReducedMotion;

  const handleScrollToSimulator = () => {
    const el = document.getElementById("simulador");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="relative z-10 min-h-dvh flex flex-col overflow-x-clip">
      {/* Global 2px Neon-Lime Scroll Progress Bar */}
      <GlobalScrollProgress />

      {/* Floating Translucent Navbar */}
      <header className="fixed top-0 inset-x-0 z-40 pointer-events-none px-4 sm:px-6 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:pt-[calc(1rem+env(safe-area-inset-top))]">
        <div className="mx-auto w-full max-w-6xl">
          <div className="pointer-events-auto w-full h-[54px] flex items-center justify-between gap-2 sm:gap-3 rounded-full bg-white/75 dark:bg-[#0B0B10]/72 backdrop-blur-2xl backdrop-saturate-150 border border-black/[0.08] dark:border-white/[0.1] px-3 sm:px-4">
            <a
              href="#"
              aria-label="Creative Life início"
              className="shrink-0 rounded-full"
            >
              <BrandLogo />
            </a>

            <nav
              aria-label="Seções da página"
              className="hidden md:flex items-center gap-1"
            >
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="rounded-full px-3.5 py-1.5 font-display text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                >
                  {link.label}
                </a>
              ))}
            </nav>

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
                onClick={() => handleOpenAuth("login", "navbar")}
                className="rounded-full px-2.5 sm:px-4 py-1.5 text-xs sm:text-sm font-display font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] cursor-pointer whitespace-nowrap"
              >
                Entrar
              </button>

              <button
                type="button"
                onClick={() => handleOpenAuth("signup", "navbar")}
                className="rounded-full border border-black/10 bg-[#B8FF00] hover:bg-[#c5ff29] px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-display font-semibold text-[#09090B] transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
              >
                Criar conta
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full">
        {/* Section 1: Hero Cinematográfico with Lateral Split Scroll */}
        <section
          ref={heroRef}
          className="relative overflow-x-clip pt-[calc(6rem+env(safe-area-inset-top))] sm:pt-[calc(7rem+env(safe-area-inset-top))] pb-10 sm:pb-14"
        >
          <FluidSilkBackdrop variant="hero" className="opacity-70" />

          <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-8 lg:gap-12 items-center">
              {/* Left Editorial Copy */}
              <motion.div
                style={
                  enableHeroLateral
                    ? { x: leftCopyX, opacity: leftCopyOpacity }
                    : undefined
                }
                className="text-left will-change-transform"
              >
                <motion.div
                  initial={
                    prefersReducedMotion
                      ? false
                      : { opacity: 0.2, y: 18, scale: 0.985 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                >
                  <p className="text-xs font-display font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                    Creative Life · Espaço pessoal
                  </p>

                  <h1 className="mt-3.5 font-display text-4xl sm:text-5xl lg:text-[56px] font-medium tracking-[-0.035em] leading-[1.04] text-[var(--text-primary)]">
                    Onde sua rotina
                    <br />
                    <span className="italic font-normal text-[var(--accent-lime-text)]">
                      vira criação.
                    </span>
                  </h1>

                  <p className="mt-5 max-w-xl text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]">
                    Agenda, mapa anual de hábitos, metas de 2027, leituras, notas
                    limpas e estúdio de conteúdo em uma interface minimalista
                    sincronizada na nuvem.
                  </p>

                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleOpenAuth("signup", "hero")}
                      className="inline-flex items-center justify-center gap-2 rounded-full border border-black/10 bg-[#B8FF00] hover:bg-[#c5ff29] active:scale-[0.99] px-6 py-3 font-display text-sm font-semibold text-[#09090B] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Começar gratuitamente</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={handleScrollToSimulator}
                      className="inline-flex items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-glass)] hover:bg-[var(--surface-hover)] backdrop-blur-xl px-5 py-3 font-display text-sm font-semibold text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Explorar simulador</span>
                      <ArrowDownRight className="h-4 w-4 text-[var(--text-secondary)]" />
                    </button>
                  </div>
                </motion.div>
              </motion.div>

              {/* Right Auto-Cycling Floating Spotlight Showcase */}
              <motion.div
                style={
                  enableHeroLateral
                    ? {
                        x: rightCardX,
                        rotate: rightCardRotate,
                        opacity: rightCardOpacity,
                      }
                    : undefined
                }
                className="will-change-transform"
              >
                <motion.div
                  initial={
                    prefersReducedMotion
                      ? false
                      : { opacity: 0.2, y: 20, scale: 0.98 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    duration: 0.45,
                    delay: 0.06,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  <HeroSpotlightCard />
                </motion.div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Seamless 60fps Infinite Marquee */}
        <ScrollCardReveal>
          <div
            aria-label="Módulos do Creative Life"
            className="cl-marquee relative border-y border-black/[0.08] dark:border-white/[0.08] bg-white/55 dark:bg-[#0B0B10]/55 backdrop-blur-md py-3.5 overflow-hidden"
          >
            <div className="cl-marquee-track items-center">
              {[0, 1].map((dupIdx) => (
                <div
                  key={dupIdx}
                  aria-hidden={dupIdx === 1 ? "true" : undefined}
                  className="flex items-center shrink-0"
                >
                  {[0, 1].map((repeatIdx) =>
                    MARQUEE_WORDS.map((word) => (
                      <span
                        key={`${dupIdx}-${repeatIdx}-${word}`}
                        className="inline-flex items-center gap-6 sm:gap-8 px-3 sm:px-4 font-display text-xs sm:text-sm font-medium uppercase tracking-[0.2em] text-[var(--text-secondary)] whitespace-nowrap"
                      >
                        <span>{word}</span>
                        <span
                          aria-hidden="true"
                          className="h-1 w-1 rounded-full bg-[var(--accent-lime-fill)]"
                        />
                      </span>
                    ))
                  )}
                </div>
              ))}
            </div>
          </div>
        </ScrollCardReveal>

        {/* Main Content Container for Sections 2 - 5 */}
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          {/* Section 2: Real 100% In-Memory Interactive Sandbox */}
          <section
            id="simulador"
            className="scroll-mt-24 mt-14 sm:mt-18 text-left"
          >
            <ScrollHeadingReveal className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 sm:mb-7">
              <div className="max-w-2xl">
                <p className="text-xs font-display font-semibold uppercase tracking-[0.14em] text-[var(--accent-lime-text)]">
                  Simulador ao vivo
                </p>
                <h2 className="mt-2 font-display text-2xl sm:text-4xl font-medium tracking-[-0.03em] leading-[1.12] text-[var(--text-primary)]">
                  Teste agora,{" "}
                  <span className="italic font-normal text-[var(--accent-lime-text)]">
                    sem criar conta.
                  </span>
                </h2>
              </div>
              <p className="max-w-sm text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]">
                Navegue pelos 7 módulos reais, crie tarefas, registre água e
                mova cards no Kanban. Tudo roda em memória.
              </p>
            </ScrollHeadingReveal>

            <ScrollStageReveal>
              <InteractiveSandbox
                onOpenAuth={(mode) => handleOpenAuth(mode, "sandbox")}
              />
            </ScrollStageReveal>
          </section>

          {/* Section 3: Bento Grid of Modules */}
          <LandingBentoGrid />

          {/* Section 4: Scrollytelling Workflow Chapters */}
          <WorkflowSelector />

          {/* Section 5A: Final CTA over Fluid Silk Backdrop */}
          <section className="mt-16 sm:mt-20 mb-14 sm:mb-16">
            <ScrollCardReveal>
              <div className="relative overflow-hidden rounded-3xl border border-black/[0.08] dark:border-white/[0.1] bg-white/80 dark:bg-[#0B0B10]/80 backdrop-blur-xl px-6 py-10 sm:px-10 sm:py-12">
                <FluidSilkBackdrop variant="cta" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-8 text-left">
                  <ScrollHeadingReveal className="max-w-xl">
                    <p className="text-xs font-display font-semibold uppercase tracking-[0.14em] text-[var(--accent-lime-text)]">
                      Comece hoje
                    </p>
                    <h2 className="mt-2.5 font-display text-3xl sm:text-4xl lg:text-[44px] font-medium tracking-[-0.03em] leading-[1.08] text-[var(--text-primary)]">
                      Menos ruído,{" "}
                      <span className="italic font-normal text-[var(--accent-lime-text)]">
                        mais constância.
                      </span>
                    </h2>
                    <p className="mt-3 text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]">
                      Crie sua conta gratuita em segundos com Google ou e-mail e
                      mantenha sua rotina sincronizada em todos os dispositivos.
                    </p>
                  </ScrollHeadingReveal>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenAuth("signup", "final_cta")}
                      className="inline-flex items-center justify-center gap-2 rounded-full border border-black/10 bg-[#B8FF00] hover:bg-[#c5ff29] active:scale-[0.99] px-6 py-3 font-display text-sm font-semibold text-[#09090B] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Começar gratuitamente</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenAuth("login", "final_cta")}
                      className="inline-flex items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-glass-strong)] hover:bg-[var(--surface-hover)] px-6 py-3 font-display text-sm font-semibold text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Entrar
                    </button>
                  </div>
                </div>
              </div>
            </ScrollCardReveal>
          </section>
        </div>
      </main>

      {/* Clean Minimal Footer with Legal Links & LGPD Identification */}
      <footer className="border-t border-black/[0.08] dark:border-white/[0.08] py-8">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 space-y-5">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2">
              <BrandLogo />
              <p className="text-xs text-[var(--text-muted)]">
                © 2026 {LEGAL_APP_NAME}. Clareza diária, consistência anual e
                criação.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-display font-medium text-[var(--text-secondary)]">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="transition-colors hover:text-[var(--text-primary)]"
                >
                  {link.label}
                </a>
              ))}
              <Link
                href="/privacidade"
                className="transition-colors hover:text-[var(--text-primary)]"
              >
                Privacidade
              </Link>
              <Link
                href="/termos"
                className="transition-colors hover:text-[var(--text-primary)]"
              >
                Termos de Uso
              </Link>
              <Link
                href="/cookies"
                className="transition-colors hover:text-[var(--text-primary)]"
              >
                Cookies
              </Link>
              <button
                type="button"
                onClick={openPreferences}
                className="transition-colors hover:text-[var(--text-primary)] cursor-pointer"
              >
                Preferências de cookies
              </button>
              <button
                type="button"
                onClick={() => handleOpenAuth("login", "footer")}
                className="transition-colors hover:text-[var(--text-primary)] cursor-pointer"
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => handleOpenAuth("signup", "footer")}
                className="font-semibold text-[var(--accent-lime-text)] transition-opacity hover:opacity-85 cursor-pointer"
              >
                Criar conta
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06] text-[11px] leading-relaxed text-[var(--text-muted)]">
            {LEGAL_APP_NAME} · Operado por {LEGAL_OPERATOR_NAME} ·{" "}
            {LEGAL_OPERATOR_CITY} · Contato e Privacidade:{" "}
            <a
              href={`mailto:${LEGAL_CONTACT_EMAIL}`}
              className="underline underline-offset-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {LEGAL_CONTACT_EMAIL}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
