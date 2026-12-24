"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Maximize2,
  Minimize2,
  Moon,
  RotateCcw,
  Sun,
} from "lucide-react";
import {
  CreativeLifeProvider,
  useCreativeLife,
} from "@/context/CreativeLifeContext";
import { useTheme } from "@/context/ThemeContext";
import { acquireBodyScrollLock } from "@/lib/body-scroll-lock";
import { TopNav } from "@/components/layout/TopNav";
import { MobileDock } from "@/components/layout/MobileDock";
import { OverviewModule } from "@/components/modules/OverviewModule";
import { WeekModule } from "@/components/modules/WeekModule";
import { HabitsModule } from "@/components/modules/HabitsModule";
import { GoalsModule } from "@/components/modules/GoalsModule";
import { ReadingModule } from "@/components/modules/ReadingModule";
import { NotesModule } from "@/components/modules/NotesModule";
import { ContentModule } from "@/components/modules/ContentModule";

interface InteractiveSandboxProps {
  onOpenAuth: (mode: "login" | "signup") => void;
}

const emptySubscribe = () => () => {};

function SandboxWorkspaceShell({
  onOpenAuth,
}: InteractiveSandboxProps) {
  const { isHydrated, activeModule, resetSandbox } = useCreativeLife();
  const { theme, toggleTheme } = useTheme();
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [wasReset, setWasReset] = useState(false);
  const resetTimerRef = useRef<number | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const fullscreenToggleRef = useRef<HTMLButtonElement>(null);
  const wasFullscreenRef = useRef(false);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen) {
      if (wasFullscreenRef.current) {
        wasFullscreenRef.current = false;
        fullscreenToggleRef.current?.focus();
      }
      return;
    }

    wasFullscreenRef.current = true;
    const releaseScrollLock = acquireBodyScrollLock();
    fullscreenToggleRef.current?.focus();

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        setIsFullscreen(false);
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => {
      releaseScrollLock();
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isFullscreen]);

  const handleResetDemo = () => {
    resetSandbox();
    setWasReset(true);
    if (viewportRef.current) {
      viewportRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setWasReset(false);
      resetTimerRef.current = null;
    }, 1800);
  };

  const renderActiveModule = () => {
    switch (activeModule) {
      case "overview":
        return <OverviewModule />;
      case "week":
        return <WeekModule />;
      case "habits":
        return <HabitsModule />;
      case "goals":
        return <GoalsModule />;
      case "reading":
        return <ReadingModule />;
      case "notes":
        return <NotesModule />;
      case "content":
        return <ContentModule />;
    }
  };

  const handleRequestSignUp = () => {
    setIsFullscreen(false);
    onOpenAuth("signup");
  };

  const sandboxNode = (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-[45] flex flex-col bg-[var(--bg-canvas)] text-left"
          : "w-full rounded-2xl sm:rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/85 backdrop-blur-xl shadow-2xl overflow-hidden flex flex-col h-[580px] sm:h-[680px] text-left"
      }
      role={isFullscreen ? "dialog" : "region"}
      aria-modal={isFullscreen ? "true" : undefined}
      aria-label="Simulador interativo do Creative Life"
    >
      {/* Slim Top Chrome Bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-glass)] bg-[var(--surface-glass-strong)] px-3 sm:px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-lime-fill)] animate-pulse"
          />
          <span className="inline-flex items-center rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-2.5 py-0.5 font-display text-[11px] font-bold text-[var(--accent-purple-text)] whitespace-nowrap">
            Simulador interativo
          </span>
          <span
            aria-hidden="true"
            className="hidden md:inline text-xs text-[var(--text-muted)]"
          >
            ·
          </span>
          <span className="hidden md:inline text-xs text-[var(--text-secondary)] truncate">
            Teste livremente sem criar conta
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
          <button
            type="button"
            onClick={handleResetDemo}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-display font-semibold text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
          >
            {wasReset ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-300">
                  Demo restaurada
                </span>
              </>
            ) : (
              <>
                <RotateCcw className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <span>Resetar demo</span>
              </>
            )}
          </button>

          {isFullscreen && (
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Alternar modo claro e escuro"
              title={
                theme === "dark"
                  ? "Mudar para modo claro"
                  : "Mudar para modo escuro"
              }
              className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          <button
            ref={fullscreenToggleRef}
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-display font-semibold text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <span>Fechar simulador</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <span>Tela cheia</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleRequestSignUp}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#B8FF00] hover:bg-[#c5ff29] active:scale-[0.98] px-3 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-display font-semibold text-[#09090B] lime-glow transition-all cursor-pointer whitespace-nowrap"
          >
            <span className="sm:hidden">Criar conta</span>
            <span className="hidden sm:inline">Criar conta para salvar</span>
          </button>
        </div>
      </div>

      {/* Inner Scrollable Workspace Viewport */}
      <div
        ref={viewportRef}
        className="relative flex-1 overflow-y-auto overflow-x-hidden flex flex-col"
      >
        {!isHydrated ? (
          <div
            role="status"
            aria-live="polite"
            className="flex-1 flex items-center justify-center p-8"
          >
            <div className="flex flex-col items-center gap-3.5">
              <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-black/[0.08] dark:border-white/10">
                <svg
                  viewBox="0 0 64 64"
                  fill="none"
                  aria-hidden="true"
                  className="cl-orbit-arc pointer-events-none absolute -inset-px h-16 w-16"
                >
                  <circle
                    cx="32"
                    cy="32"
                    r="31"
                    stroke="var(--accent-lime-fill)"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeDasharray="48 148"
                  />
                </svg>
                <span className="relative z-10 flex items-center justify-center">
                  <Image
                    src="/logo-icon.png"
                    alt=""
                    width={32}
                    height={32}
                    loading="eager"
                    className="h-8 w-8 object-contain drop-shadow-[0_1px_6px_rgba(101,163,13,0.22)] dark:drop-shadow-[0_0_10px_rgba(184,255,0,0.28)]"
                  />
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Carregando simulador interativo...
              </p>
            </div>
          </div>
        ) : (
          <>
            <TopNav />

            <div className="flex-1 mx-auto w-full max-w-6xl px-3 sm:px-6 pt-4 pb-8">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeModule}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                >
                  {renderActiveModule()}
                </motion.div>
              </AnimatePresence>
            </div>

            <MobileDock />
          </>
        )}
      </div>
    </div>
  );

  if (isFullscreen && isClient) {
    return (
      <>
        <div
          aria-hidden="true"
          className="w-full h-[580px] sm:h-[680px] rounded-2xl sm:rounded-3xl border border-[var(--border-glass)] bg-[var(--surface-subtle)]"
        />
        {createPortal(sandboxNode, document.body)}
      </>
    );
  }

  return sandboxNode;
}

export function InteractiveSandbox({ onOpenAuth }: InteractiveSandboxProps) {
  return (
    <CreativeLifeProvider
      sandboxMode
      onRequestSignUp={() => onOpenAuth("signup")}
    >
      <SandboxWorkspaceShell onOpenAuth={onOpenAuth} />
    </CreativeLifeProvider>
  );
}
