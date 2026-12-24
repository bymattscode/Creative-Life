"use client";

import React, { useState } from "react";
import Image from "next/image";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import {
  CreativeLifeProvider,
  useCreativeLife,
} from "@/context/CreativeLifeContext";
import { ThemeProvider, useTheme } from "@/context/ThemeContext";
import { LandingPage } from "@/components/landing/LandingPage";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { TopNav } from "@/components/layout/TopNav";
import { MobileDock } from "@/components/layout/MobileDock";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { SettingsModal } from "@/components/settings/SettingsModal";
import { AccountSecurityModal } from "@/components/settings/AccountSecurityModal";
import { OverviewModule } from "@/components/modules/OverviewModule";
import { WeekModule } from "@/components/modules/WeekModule";
import { HabitsModule } from "@/components/modules/HabitsModule";
import { GoalsModule } from "@/components/modules/GoalsModule";
import { ReadingModule } from "@/components/modules/ReadingModule";
import { NotesModule } from "@/components/modules/NotesModule";
import { ContentModule } from "@/components/modules/ContentModule";
import { InteractiveBackground } from "@/components/ui/InteractiveBackground";

function AtmosphericBackdrop() {
  const { theme } = useTheme();
  const isLight = theme === "light";

  return (
    <>
      {/* Smooth, zero-grain vertical light beams and pure purple edge ambient glows (zero green glow) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-20 overflow-hidden"
      >
        <div className="atmospheric-beams absolute inset-0" />

        {/* Left vertical deep purple edge aura */}
        <div
          className="absolute -top-32 -left-36 h-[560px] w-[520px] rounded-full blur-[150px]"
          style={{
            background: isLight
              ? "radial-gradient(circle, rgba(124, 58, 237, 0.13) 0%, rgba(167, 139, 250, 0.05) 50%, transparent 72%)"
              : "radial-gradient(circle, rgba(76, 29, 149, 0.38) 0%, rgba(46, 16, 101, 0.16) 50%, transparent 74%)",
          }}
        />

        {/* Top-right subtle deep purple / cool slate edge aura (zero green/yellow) */}
        <div
          className="absolute -top-44 right-[-12%] h-[480px] w-[540px] rounded-full blur-[155px]"
          style={{
            background: isLight
              ? "radial-gradient(circle, rgba(109, 40, 217, 0.09) 0%, rgba(148, 163, 184, 0.06) 52%, transparent 74%)"
              : "radial-gradient(circle, rgba(76, 29, 149, 0.28) 0%, rgba(46, 16, 101, 0.12) 48%, transparent 74%)",
          }}
        />

        {/* Bottom-center deep purple atmospheric anchor */}
        <div
          className="absolute -bottom-56 left-1/2 -translate-x-1/2 h-[420px] w-[760px] rounded-full blur-[160px]"
          style={{
            background: isLight
              ? "radial-gradient(circle, rgba(109, 40, 217, 0.08) 0%, transparent 70%)"
              : "radial-gradient(circle, rgba(46, 16, 101, 0.3) 0%, transparent 72%)",
          }}
        />
      </div>

      {/* Interactive magnetic dot-matrix canvas (-z-10) */}
      <InteractiveBackground />
    </>
  );
}

function HydrationSkeleton({
  label = "Preparando Creative Life...",
}: {
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-dvh flex items-center justify-center px-4"
    >
      <div className="flex flex-col items-center gap-3.5">
        <div className="relative flex h-16 w-16 items-center justify-center">
          {/* Soft ambient lime halo tuned for both Dark and Light canvases */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-1.5 rounded-full bg-[#84CC16]/30 dark:bg-[#B8FF00]/28 blur-xl"
          />
          {/* Subtle expanding neon-lime pulse ring */}
          <span
            aria-hidden="true"
            className="cl-rocket-ring pointer-events-none absolute inset-1.5 rounded-full border border-[#65A30D]/45 dark:border-[#B8FF00]/45"
          />
          {/* Transparent neon-lime rocket in diagonal takeoff float */}
          <span className="cl-rocket-float relative z-10 flex items-center justify-center">
            <Image
              src="/logo-icon.png"
              alt=""
              width={40}
              height={40}
              priority
              className="h-10 w-10 object-contain drop-shadow-[0_2px_10px_rgba(101,163,13,0.22)] dark:drop-shadow-[0_0_12px_rgba(184,255,0,0.26)]"
            />
          </span>
        </div>

        <p className="font-display text-xs font-medium tracking-wide text-[var(--text-secondary)]">
          {label}
        </p>
      </div>
    </div>
  );
}

type PublicView = "landing" | "login" | "signup";

function CreativeLifeShell() {
  const { user, isAuthLoading, isSupabaseEnabled } = useAuth();
  const { state, isHydrated, activeModule } = useCreativeLife();
  const [publicView, setPublicView] = useState<PublicView>("landing");

  if (isSupabaseEnabled && isAuthLoading) {
    return <HydrationSkeleton label="Verificando sessão..." />;
  }

  if (isSupabaseEnabled && !user) {
    if (publicView === "landing") {
      return <LandingPage onOpenAuth={(mode) => setPublicView(mode)} />;
    }
    return (
      <AuthScreen
        key={publicView}
        initialMode={publicView}
        onBackToLanding={() => setPublicView("landing")}
      />
    );
  }

  if (!isHydrated) {
    return (
      <HydrationSkeleton
        label={
          isSupabaseEnabled
            ? "Sincronizando Creative Life..."
            : "Preparando Creative Life..."
        }
      />
    );
  }

  if (!state.profile.onboardingCompleted) {
    return (
      <main className="relative z-10">
        <OnboardingFlow />
      </main>
    );
  }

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

  return (
    <div className="relative z-10 min-h-dvh flex flex-col">
      <TopNav />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-24 sm:pt-28 pb-32 lg:pb-16">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeModule}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            {renderActiveModule()}
          </motion.div>
        </AnimatePresence>
      </main>

      <MobileDock />
      <SettingsModal />
      <AccountSecurityModal />
    </div>
  );
}

export function CreativeLifeApp() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <CreativeLifeProvider>
            <div className="relative min-h-dvh text-[var(--text-primary)]">
              <AtmosphericBackdrop />
              <CreativeLifeShell />
            </div>
          </CreativeLifeProvider>
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
