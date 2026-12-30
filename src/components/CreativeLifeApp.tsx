"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  CalendarCheck2,
  Eye,
  RotateCcw,
  ShieldAlert,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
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
import { WhatsappRequiredModal } from "@/components/settings/WhatsappRequiredModal";
import { QuickTutorialModal } from "@/components/settings/QuickTutorialModal";
import { ShareWorkspaceModal } from "@/components/sharing/ShareWorkspaceModal";
import { EmptyTeamDecisionModal } from "@/components/sharing/EmptyTeamDecisionModal";
import { isValidBrazilWhatsapp } from "@/lib/whatsapp";
import { trackEvent } from "@/lib/analytics/events";
import {
  POST_AUTH_REDIRECT_KEY,
  sanitizeInviteRedirectPath,
} from "@/lib/collaboration/types";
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
              className="h-9 w-9 object-contain"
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

function QuickTutorialAutoOpenController({
  isBlockedByWhatsApp,
}: {
  isBlockedByWhatsApp: boolean;
}) {
  const { hasMadeChoice, isPreferencesOpen } = useCookieConsent();
  const {
    isSandbox,
    isHydrated,
    isSettingsOpen,
    isAccountModalOpen,
    isNotificationsModalOpen,
    isTutorialOpen,
    setIsTutorialOpen,
    hasSeenTutorial,
  } = useCreativeLife();

  const autoOpenedRef = useRef(false);

  useEffect(() => {
    if (isSandbox || !isHydrated) return;
    if (isBlockedByWhatsApp || hasSeenTutorial || autoOpenedRef.current) return;
    if (!hasMadeChoice || isPreferencesOpen) return;
    if (
      isSettingsOpen ||
      isAccountModalOpen ||
      isNotificationsModalOpen ||
      isTutorialOpen
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      autoOpenedRef.current = true;
      setIsTutorialOpen(true);
    }, 600);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    isSandbox,
    isHydrated,
    isBlockedByWhatsApp,
    hasSeenTutorial,
    hasMadeChoice,
    isPreferencesOpen,
    isSettingsOpen,
    isAccountModalOpen,
    isNotificationsModalOpen,
    isTutorialOpen,
    setIsTutorialOpen,
  ]);

  return null;
}

function NotificationsAutoPromptController({
  isBlockedByWhatsApp,
}: {
  isBlockedByWhatsApp: boolean;
}) {
  const { user, isSupabaseEnabled } = useAuth();
  const { hasMadeChoice, isPreferencesOpen } = useCookieConsent();
  const { isIosSafari, isStandalone } = usePwaInstall();
  const {
    isSandbox,
    isSettingsOpen,
    isAccountModalOpen,
    isNotificationsModalOpen,
    isTutorialOpen,
    hasSeenTutorial,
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

  // Smoothly auto-open NotificationsModal (~1000ms) only after WhatsApp AND Quick Tutorial are resolved
  useEffect(() => {
    if (isSandbox || !isSupabaseEnabled || !userId) return;
    // Always wait until WhatsApp first-access check/modal is resolved
    if (isBlockedByWhatsApp) return;
    // Always wait until Quick Tutorial has been seen/skipped
    if (!hasSeenTutorial || isTutorialOpen) return;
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
    isBlockedByWhatsApp,
    hasSeenTutorial,
    isTutorialOpen,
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

interface GoogleCalendarToast {
  type: "connected" | "error";
  message: string;
}

function CreativeLifeShell() {
  const router = useRouter();
  const {
    user,
    isAuthLoading,
    isSupabaseEnabled,
    userWhatsapp,
    isUserProfileLoaded,
    isUserProfileUnavailable,
  } = useAuth();
  const {
    state,
    isHydrated,
    activeModule,
    setGoogleCalendarSyncEnabled,
    activeTeam,
    isViewingTeam,
    isTeamArchived,
    activeTeamRole,
    isReadOnly,
    switchTeam,
    updateTeamBoard,
    evictionNotice,
    clearEvictionNotice,
  } = useCreativeLife();
  const [publicView, setPublicView] = useState<PublicView>("landing");
  const [gcalToast, setGcalToast] = useState<GoogleCalendarToast | null>(null);
  const [isReactivatingBanner, setIsReactivatingBanner] = useState(false);
  const inviteRedirectTriggeredRef = useRef(false);

  // Auto-dismiss instant eviction toast after 7 seconds
  useEffect(() => {
    if (!evictionNotice) return;
    const timer = window.setTimeout(() => {
      clearEvictionNotice();
    }, 7000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [evictionNotice, clearEvictionNotice]);

  const hasValidWhatsapp = isValidBrazilWhatsapp(userWhatsapp ?? "", {
    stripCountryCode: true,
  });

  const isWhatsappRequiredBlocked = Boolean(
    isSupabaseEnabled &&
      !isAuthLoading &&
      user &&
      isUserProfileLoaded &&
      !isUserProfileUnavailable &&
      !hasValidWhatsapp
  );

  const isFlowBlockedByWhatsApp = Boolean(
    isSupabaseEnabled &&
      user &&
      (!isUserProfileLoaded || isWhatsappRequiredBlocked)
  );

  // Capture ?auth=login|signup and ?next=/convite/<token> query params on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (cancelled) return;
      const url = new URL(window.location.href);
      const authParam = url.searchParams.get("auth");
      const nextParam = sanitizeInviteRedirectPath(url.searchParams.get("next"));

      if (nextParam) {
        try {
          window.sessionStorage.setItem(POST_AUTH_REDIRECT_KEY, nextParam);
          window.localStorage.setItem(POST_AUTH_REDIRECT_KEY, nextParam);
        } catch {
          // Ignore storage restrictions
        }
      }

      if (authParam === "login" || authParam === "signup") {
        setPublicView(authParam);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Automatically return authenticated user to pending invite acceptance page
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isSupabaseEnabled || isAuthLoading || !user) {
      inviteRedirectTriggeredRef.current = false;
      return;
    }
    if (inviteRedirectTriggeredRef.current) return;

    let safeInvitePath: string | null = null;
    try {
      const urlNext = new URL(window.location.href).searchParams.get("next");
      const sessionNext = window.sessionStorage.getItem(POST_AUTH_REDIRECT_KEY);
      const localNext = window.localStorage.getItem(POST_AUTH_REDIRECT_KEY);
      safeInvitePath =
        sanitizeInviteRedirectPath(urlNext) ??
        sanitizeInviteRedirectPath(sessionNext) ??
        sanitizeInviteRedirectPath(localNext);
    } catch {
      safeInvitePath = null;
    }

    if (!safeInvitePath) return;

    inviteRedirectTriggeredRef.current = true;
    try {
      window.sessionStorage.removeItem(POST_AUTH_REDIRECT_KEY);
      window.localStorage.removeItem(POST_AUTH_REDIRECT_KEY);
    } catch {
      // Ignore storage restrictions
    }

    router.replace(`${safeInvitePath}?auto=1`);
  }, [isSupabaseEnabled, isAuthLoading, user, router]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    let dismissTimer: number | null = null;

    void Promise.resolve().then(() => {
      if (cancelled) return;
      const url = new URL(window.location.href);
      const statusParam = url.searchParams.get("gcal");
      if (statusParam !== "connected" && statusParam !== "error") return;

      url.searchParams.delete("gcal");
      const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, "", cleanUrl || "/");

      if (statusParam === "connected") {
        setGoogleCalendarSyncEnabled(true);
        trackEvent("google_calendar_connected", { source: "oauth_callback" });
        setGcalToast({
          type: "connected",
          message: "Google Agenda conectado com sucesso!",
        });
        dismissTimer = window.setTimeout(() => setGcalToast(null), 5000);
      } else {
        setGcalToast({
          type: "error",
          message:
            "Não foi possível conectar o Google Agenda. Tente novamente.",
        });
        dismissTimer = window.setTimeout(() => setGcalToast(null), 6000);
      }
    });

    return () => {
      cancelled = true;
      if (dismissTimer !== null) {
        window.clearTimeout(dismissTimer);
      }
    };
  }, [setGoogleCalendarSyncEnabled]);

  const isCheckingSession = isSupabaseEnabled && isAuthLoading;
  const isPublicUnauthenticated =
    isSupabaseEnabled && !isAuthLoading && !user;
  const isCheckingUserProfile = Boolean(
    isSupabaseEnabled && !isAuthLoading && user && !isUserProfileLoaded
  );
  const isHydratingWorkspace =
    !isCheckingSession &&
    !isPublicUnauthenticated &&
    (!isHydrated || isCheckingUserProfile);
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

    if (isWhatsappRequiredBlocked) {
      return (
        <main className="relative z-10 min-h-dvh">
          <WhatsappRequiredModal open />
        </main>
      );
    }

    if (!isViewingTeam && !state.profile.onboardingCompleted) {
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
          {isViewingTeam && isReadOnly && activeTeam && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-glass)] backdrop-blur-xl px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                {isTeamArchived ? (
                  <Archive className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                ) : (
                  <Eye className="h-3.5 w-3.5 shrink-0 text-[var(--accent-lime-text)]" />
                )}
                <span>
                  {isTeamArchived ? (
                    <>
                      Quadro salvo{" "}
                      <strong className="font-semibold text-[var(--text-primary)]">
                        &ldquo;{activeTeam.name}&rdquo;
                      </strong>{" "}
                      em modo consulta.
                    </>
                  ) : (
                    <>
                      Você está visualizando o quadro{" "}
                      <strong className="font-semibold text-[var(--text-primary)]">
                        &ldquo;{activeTeam.name}&rdquo;
                      </strong>{" "}
                      como Membro (somente leitura).
                    </>
                  )}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isTeamArchived && activeTeamRole === "owner" && (
                  <button
                    type="button"
                    disabled={isReactivatingBanner}
                    onClick={async () => {
                      setIsReactivatingBanner(true);
                      try {
                        await updateTeamBoard(activeTeam.id, {
                          status: "active",
                        });
                      } finally {
                        setIsReactivatingBanner(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-3 py-1 font-display text-[11px] font-bold text-[#09090B] shadow-none transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reativar quadro</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => switchTeam(null)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1 font-display text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-3 w-3" />
                  <span>Voltar ao Meu Espaço</span>
                </button>
              </div>
            </div>
          )}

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
        <ShareWorkspaceModal />
        <EmptyTeamDecisionModal />
        <SettingsModal />
        <AccountSecurityModal />
        <QuickTutorialModal />
        <QuickTutorialAutoOpenController
          isBlockedByWhatsApp={isFlowBlockedByWhatsApp}
        />
        <NotificationsModal />
        <NotificationsAutoPromptController
          isBlockedByWhatsApp={isFlowBlockedByWhatsApp}
        />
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

      <AnimatePresence>
        {evictionNotice && (
          <motion.div
            key={`eviction-toast-${evictionNotice.id}`}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="app-modal-surface fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 flex sm:max-w-sm items-center gap-3 rounded-2xl px-4 py-3"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400">
              <ShieldAlert className="h-4 w-4" />
            </span>

            <p className="text-xs font-medium leading-snug text-[var(--text-primary)]">
              Seu acesso ao quadro &ldquo;{evictionNotice.teamName}&rdquo; foi
              encerrado.
            </p>

            <button
              type="button"
              onClick={clearEvictionNotice}
              aria-label="Fechar aviso de acesso encerrado"
              className="ml-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {gcalToast && (
          <motion.div
            key="gcal-toast"
            role={gcalToast.type === "error" ? "alert" : "status"}
            aria-live="polite"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-6 right-4 sm:right-6 z-50 flex max-w-sm items-center gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-xl ${
              gcalToast.type === "connected"
                ? "border-[var(--accent-lime-border)] bg-white/92 dark:bg-[#0B0B10]/92 text-[var(--text-primary)]"
                : "border-red-500/35 bg-white/92 dark:bg-[#0B0B10]/92 text-[var(--text-primary)]"
            }`}
          >
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                gcalToast.type === "connected"
                  ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                  : "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
              }`}
            >
              {gcalToast.type === "connected" ? (
                <CalendarCheck2 className="h-4 w-4" />
              ) : (
                <AlertCircle className="h-4 w-4" />
              )}
            </span>

            <p className="text-xs font-medium leading-snug text-[var(--text-primary)]">
              {gcalToast.message}
            </p>

            <button
              type="button"
              onClick={() => setGcalToast(null)}
              aria-label="Fechar aviso do Google Agenda"
              className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export function CreativeLifeApp() {
  return (
    <CreativeLifeProvider>
      <div className="relative min-h-dvh text-[var(--text-primary)]">
        <AtmosphericBackdrop />
        <CreativeLifeShell />
      </div>
    </CreativeLifeProvider>
  );
}
