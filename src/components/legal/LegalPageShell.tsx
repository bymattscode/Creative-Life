"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Moon, Sun } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useCookieConsent } from "@/context/CookieConsentContext";
import {
  LEGAL_APP_NAME,
  LEGAL_CONTACT_EMAIL,
  LEGAL_LAST_UPDATED,
  LEGAL_OPERATOR_CITY,
  LEGAL_OPERATOR_NAME,
} from "@/config/legal";
import { BrandLogo } from "@/components/ui/BrandLogo";

interface LegalPageShellProps {
  activePath: "/privacidade" | "/termos" | "/cookies";
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

const LEGAL_NAV = [
  { href: "/privacidade", label: "Privacidade" },
  { href: "/termos", label: "Termos de Uso" },
  { href: "/cookies", label: "Cookies" },
] as const;

export function LegalPageShell({
  activePath,
  eyebrow,
  title,
  subtitle,
  children,
}: LegalPageShellProps) {
  const { theme, toggleTheme } = useTheme();
  const { openPreferences } = useCookieConsent();

  return (
    <div className="relative min-h-dvh flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-x-clip">
      {/* Subtle atmospheric vertical beams */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div className="atmospheric-beams absolute inset-0 opacity-75" />
      </div>

      {/* Clean Floating Top Bar */}
      <header className="sticky top-0 z-30 px-4 sm:px-6 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:pt-[calc(1rem+env(safe-area-inset-top))]">
        <div className="mx-auto w-full max-w-4xl">
          <div className="w-full h-[54px] flex items-center justify-between gap-2 rounded-full bg-white/80 dark:bg-[#0B0B10]/80 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.1] px-3 sm:px-4">
            <Link
              href="/"
              aria-label="Voltar para o Creative Life"
              className="shrink-0 rounded-full"
            >
              <BrandLogo />
            </Link>

            <div className="flex items-center gap-2 shrink-0">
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

              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] px-3.5 py-1.5 font-display text-xs font-semibold text-[var(--text-primary)] transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Voltar</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-16">
        <div className="border-b border-[var(--border-glass)] pb-7">
          <p className="text-xs font-display font-semibold uppercase tracking-[0.14em] text-[var(--accent-lime-text)]">
            {eyebrow}
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-[-0.03em] leading-[1.1] text-[var(--text-primary)]">
            {title}
          </h1>
          <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-[var(--text-secondary)]">
            {subtitle}
          </p>
          <p className="mt-4 text-xs text-[var(--text-muted)]">
            Última atualização: {LEGAL_LAST_UPDATED}
          </p>
        </div>

        {/* Cross-navigation between the 3 legal documents */}
        <nav
          aria-label="Documentos legais"
          className="mt-6 flex flex-wrap items-center gap-2"
        >
          {LEGAL_NAV.map((item) => {
            const isActive = item.href === activePath;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`rounded-full px-3.5 py-1.5 font-display text-xs font-semibold transition-colors ${
                  isActive
                    ? "bg-[#B8FF00] text-[#09090B]"
                    : "border border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <article className="mt-8 space-y-8 text-sm sm:text-[15px] leading-relaxed text-[var(--text-secondary)]">
          {children}
        </article>
      </main>

      <footer className="border-t border-black/[0.08] dark:border-white/[0.08] py-8">
        <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 flex flex-col gap-3 text-xs text-[var(--text-muted)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 font-display font-medium text-[var(--text-secondary)]">
              {LEGAL_NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="hover:text-[var(--text-primary)] transition-colors"
                >
                  {item.label}
                </Link>
              ))}
              <button
                type="button"
                onClick={openPreferences}
                className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Preferências de cookies
              </button>
            </div>

            <Link
              href="/"
              className="font-display font-semibold text-[var(--accent-lime-text)] hover:opacity-85"
            >
              Ir para o aplicativo
            </Link>
          </div>

          <p>
            {LEGAL_APP_NAME} · Operado por {LEGAL_OPERATOR_NAME} ·{" "}
            {LEGAL_OPERATOR_CITY} · Contato e Privacidade:{" "}
            <a
              href={`mailto:${LEGAL_CONTACT_EMAIL}`}
              className="underline underline-offset-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {LEGAL_CONTACT_EMAIL}
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
