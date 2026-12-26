"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { useCookieConsent } from "@/context/CookieConsentContext";
import {
  CreativeLifeProvider,
  useCreativeLife,
} from "@/context/CreativeLifeContext";
import { useTheme } from "@/context/ThemeContext";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import {
  getCurrentBrowserPushSubscription,
  isPushPromptDismissedRecently,
  isWebPushSupported,
} from "@/lib/push/client";
import { LandingPage } from "@/components/landing/LandingPage";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { TopNav } from "@/components/layout/TopNav";
import { MobileDock } from "@/components/layout/MobileDock";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { SettingsModal } from "@/components/settings/SettingsModal";
import { AccountSecurityModal } from "@/components/settings/AccountSecurityModal";
import { NotificationsModal } from "@/components/settings/NotificationsModal";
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
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-transparent px-4 pointer-events-none"
    >
      <div className="flex flex-col items-center gap-4">
        <div className="relative flex h-[76px] w-[76px] items-center justify-center rounded-full border border-black/[0.08] dark:border-white/10">
          {/* Sleek rotating SVG neon-lime orbital progress arc */}
          <svg
            viewBox="0 0 76 76"
            fill="none"
            aria-hidden="true"
            className="cl-orbit-arc pointer-events-none absolute -inset-px h-[76px] w-[76px]"
          >
            <circle
              cx="38"
              cy="38"
              r="37"
              stroke="var(--accent-lime-fill)"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="58 175"
            />
          </svg>

          {/* Transparent official rocket held completely static at center */}
          <span className="relative z-10 flex items-center justify-center">
            <Image
              src="/logo-icon.png"
              alt=""
              width={36}
              height={36}
              loading="eager"
              className="h-9 w-9 object-contain drop-shadow-[0_1px_6px_rgba(101,163,13,0.22)] dark:drop-shadow-[0_0_10px_rgba(184,255,0,0.28)]"
            />
          </span>
        </div>

        <div className="flex flex-col items-center gap-1.5 text-center">
          <span className="font-display text-sm font-bold leading-none tracking-tight text-[var(--text-primary)]">
            Creative{" "}
            <span className="text-[var(--accent-lime-text)]">Life</span>
          </span>
          <p className="text-xs text-[var(--text-secondary)]">{label}</p>
        </div>

        {/* Continuous thin neon-lime micro progress bar */}
        <div
          aria-hidden="true"
          className="h-[2px] w-36 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.08]"
        >
          <div className="cl-loader-sweep h-full w-14 rounded-full bg-[var(--accent-lime-fill)]" />
        </div>
      </div>
    </motion.div>
  );
}

function NotificationsAutoPromptController() {
  const { user, isSupabaseEnabled } = useAuth();
  const { hasMadeChoice, isPreferencesOpen } = useCookieConsent();
  const { isIosSafari, isStandalone } = usePwaInstall();
  const {
    isSandbox,
    isSettingsOpen,
    isAccountModalOpen,
    isNotificationsModalOpen,
    openNotificationsModal,
    setPushActiveOnDevice,
    pushPromptResetSeq,
  } = useCreativeLife();

  const promptedKeyRef = useRef<string | null>(null);
  const userId = user?.id ?? null;

  // Keep Settings status badge synchronized with browser PushManager state
  useEffect(() => {
    if (isSandbox || !isSupabaseEnabled || !userId) {
      setPushActiveOnDevice(false);
      return;
    }

    let cancelled = false;
    getCurrentBrowserPushSubscription().then((sub) => {
      if (!cancelled) {
        setPushActiveOnDevice(Boolean(sub));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isSandbox, isSupabaseEnabled, userId, pushPromptResetSeq, setPushActiveOnDevice]);

  // Smoothly auto-open NotificationsModal (~1000ms) on first visit or after account reset
  useEffect(() => {
    if (isSandbox || !isSupabaseEnabled || !userId) return;
    // Wait until cookie banner and preferences modal are closed
    if (!hasMadeChoice || isPreferencesOpen) return;
    // Do not overlap with any open modal
    if (isSettingsOpen || isAccountModalOpen || isNotificationsModalOpen) return;

    const cycleKey = `${userId}:${pushPromptResetSeq}`;
    if (promptedKeyRef.current === cycleKey) return;

    const needsIosInstall = isIosSafari && !isStandalone;
    const supported = isWebPushSupported();
    if (!supported && !needsIosInstall) return;
    if (isPushPromptDismissedRecently()) return;

    let cancelled = false;

    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      if (isPushPromptDismissedRecently()) return;

      if (!needsIosInstall) {
        if (
          typeof window === "undefined" ||
          !("Notification" in window) ||
          Notification.permission !== "default"
        ) {
          return;
        }
        const existingSub = await getCurrentBrowserPushSubscription();
        if (cancelled || existingSub) return;
      }

      promptedKeyRef.current = cycleKey;
      openNotificationsModal({ autoPrompt: true });
    }, 1000);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isSandbox,
    isSupabaseEnabled,
    userId,
    hasMadeChoice,
    isPreferencesOpen,
    isIosSafari,
    isStandalone,
    isSettingsOpen,
    isAccountModalOpen,
    isNotificationsModalOpen,
    pushPromptResetSeq,
    openNotificationsModal,
  ]);

  return null;
}

type PublicView = "landing" | "login" | "signup";

function CreativeLifeShell() {
  const { user, isAuthLoading, isSupabaseEnabled } = useAuth();
  const { state, isHydrated, activeModule } = useCreativeLife();
  const [publicView, setPublicView] = useState<PublicView>("landing");

  const isCheckingSession = isSupabaseEnabled && isAuthLoading;
  const isPublicUnauthenticated =
    isSupabaseEnabled && !isAuthLoading && !user;
  const isHydratingWorkspace =
    !isCheckingSession && !isPublicUnauthenticated && !isHydrated;
  const isLoading = isCheckingSession || isHydratingWorkspace;

  const loadingLabel = isCheckingSession
    ? "Verificando sessão..."
    : isSupabaseEnabled
      ? "Sincronizando Creative Life..."
      : "Preparando Creative Life...";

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

  const renderReadyContent = () => {
    if (isPublicUnauthenticated) {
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

    if (!state.profile.onboardingCompleted) {
      return (
        <main className="relative z-10">
          <OnboardingFlow />
        </main>
      );
    }

    return (
      <div className="relative z-10 min-h-dvh flex flex-col">
        <TopNav />

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-[calc(5.75rem+env(safe-area-inset-top))] sm:pt-[calc(6.75rem+env(safe-area-inset-top))] pb-[calc(8rem+env(safe-area-inset-bottom))] lg:pb-16">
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
        <NotificationsModal />
        <NotificationsAutoPromptController />
      </div>
    );
  };

  return (
    <>
      {!isLoading && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
        >
          {renderReadyContent()}
        </motion.div>
      )}

      <AnimatePresence>
        {isLoading && (
          <HydrationSkeleton key="session-loader" label={loadingLabel} />
        )}
      </AnimatePresence>
    </>
  );
}

export function CreativeLifeApp() {
  return (
    <AuthProvider>
      <CreativeLifeProvider>
        <div className="relative min-h-dvh text-[var(--text-primary)]">
          <AtmosphericBackdrop />
          <CreativeLifeShell />
        </div>
      </CreativeLifeProvider>
    </AuthProvider>
  );
}
