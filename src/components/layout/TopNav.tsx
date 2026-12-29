"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clapperboard,
  Cloud,
  CloudOff,
  Download,
  Eye,
  FileText,
  Flame,
  LayoutGrid,
  Loader2,
  LogOut,
  Moon,
  PlusSquare,
  RotateCcw,
  Settings2,
  Share,
  ShieldCheck,
  Sun,
  Target,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { useTheme } from "@/context/ThemeContext";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import { supabase } from "@/lib/supabase";
import { MODULE_METADATA, type ModuleId } from "@/lib/storage";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { GlassModal } from "@/components/ui/GlassModal";
import { RecentActivityPopover } from "@/components/sharing/RecentActivityPopover";

export const MODULE_ICONS: Record<
  ModuleId,
  React.ComponentType<{ className?: string }>
> = {
  overview: LayoutGrid,
  week: CalendarDays,
  habits: CheckCircle2,
  goals: Target,
  reading: BookOpen,
  notes: FileText,
  content: Clapperboard,
};

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return "CR";
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function TopNav() {
  const {
    state,
    isSandbox,
    onRequestSignUp,
    syncStatus,
    retryCloudSync,
    activeModule,
    setActiveModule,
    allowedModules,
    sharedWithMe,
    pendingInvitesForMe,
    refreshShares,
    activeSharedWorkspace,
    isViewingSharedWorkspace,
    isReadOnly,
    hasSharedSpaces,
    hasCollaborators,
    onlinePeers,
    switchWorkspace,
    isShareModalOpen,
    setIsShareModalOpen,
    isSettingsOpen,
    setIsSettingsOpen,
    isAccountModalOpen,
    setIsAccountModalOpen,
    isNotificationsModalOpen,
    isTutorialOpen,
    streakStats,
    resetAccount,
  } = useCreativeLife();
  const {
    user,
    isSupabaseEnabled,
    authDisplayName,
    authEmail,
    authAvatarUrl,
    signOut,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { canInstall, hasNativePrompt, isIosSafari, promptInstall } =
    usePwaInstall();

  const [menuOpen, setMenuOpen] = useState(false);
  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false);
  const [leavingShareId, setLeavingShareId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [iosInstallOpen, setIosInstallOpen] = useState(false);
  const [scrollHidden, setScrollHidden] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const spaceMenuRef = useRef<HTMLDivElement>(null);
  const lastScrollYRef = useRef(0);

  const isHidden = isSandbox
    ? false
    : scrollHidden &&
      !menuOpen &&
      !spaceMenuOpen &&
      !isShareModalOpen &&
      !isSettingsOpen &&
      !isAccountModalOpen &&
      !iosInstallOpen &&
      !isNotificationsModalOpen &&
      !isTutorialOpen;

  useEffect(() => {
    if (isSandbox) return;
    lastScrollYRef.current = window.scrollY;

    const handleScroll = () => {
      const currentY = Math.max(0, window.scrollY);
      const delta = currentY - lastScrollYRef.current;

      if (currentY <= 80) {
        setScrollHidden(false);
        lastScrollYRef.current = currentY;
        return;
      }

      if (Math.abs(delta) < 6) {
        return;
      }

      setScrollHidden(delta > 0);
      lastScrollYRef.current = currentY;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, [isSandbox]);

  const visibleModules = allowedModules;

  const isCollabHeader = !isSandbox && (hasSharedSpaces || hasCollaborators);
  const showShareButton =
    !isSandbox && isSupabaseEnabled && Boolean(user) && !isViewingSharedWorkspace;

  const closeMenu = () => {
    setMenuOpen(false);
    setConfirmReset(false);
  };

  useEffect(() => {
    if (!spaceMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        spaceMenuRef.current &&
        !spaceMenuRef.current.contains(e.target as Node)
      ) {
        setSpaceMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setSpaceMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc, true);
    };
  }, [spaceMenuOpen]);

  const handleLeaveSharedSpace = async (shareId: string, ownerId: string) => {
    if (!supabase) return;
    setLeavingShareId(shareId);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch(`/api/shares/${encodeURIComponent(shareId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        if (activeSharedWorkspace?.ownerId === ownerId) {
          switchWorkspace(null);
        }
        await refreshShares();
      }
    } finally {
      setLeavingShareId(null);
    }
  };

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setConfirmReset(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setMenuOpen(false);
        setConfirmReset(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc, true);
    };
  }, [menuOpen]);

  const profileName = state.profile.name.trim();
  const isDefaultPlaceholder =
    profileName === "Creativo" || profileName === "Criador";
  const userName = isSandbox
    ? profileName || "Creativo"
    : (profileName && !isDefaultPlaceholder
        ? profileName
        : authDisplayName) ||
      profileName ||
      "Creativo";
  const initials = getInitials(userName);
  const showAvatarPhoto =
    !isSandbox && Boolean(authAvatarUrl) && failedAvatarUrl !== authAvatarUrl;

  return (
    <>
      {/* Subtle top viewport fade mask behind TopNav to prevent scrolled content peeking above the pill */}
      {!isSandbox && (
        <div
          aria-hidden="true"
          className={`fixed top-0 inset-x-0 h-20 pointer-events-none z-30 transition-opacity duration-300 ease-out ${
            isHidden ? "opacity-0" : "opacity-100"
          }`}
          style={{
            background:
              "linear-gradient(to bottom, var(--bg-canvas) 0%, var(--bg-canvas) 35%, transparent 100%)",
          }}
        />
      )}

      <header
        onFocus={() => {
          if (!isSandbox) setScrollHidden(false);
        }}
        className={
          isSandbox
            ? "sticky top-0 z-20 px-3 sm:px-6 pt-3"
            : `fixed top-0 inset-x-0 z-40 pointer-events-none px-4 sm:px-6 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:pt-[calc(1rem+env(safe-area-inset-top))] transition-all duration-300 ease-out ${
                isHidden
                  ? "-translate-y-[140%] opacity-0"
                  : "translate-y-0 opacity-100"
              }`
        }
      >
        <div className="mx-auto w-full max-w-6xl">
          <div
            className={`${
              isHidden ? "pointer-events-none" : "pointer-events-auto"
            } relative overflow-visible w-full h-[54px] flex items-center justify-between gap-1.5 sm:gap-2.5 rounded-full bg-white/65 dark:bg-[#0B0C12]/55 backdrop-blur-2xl backdrop-saturate-150 border border-black/[0.08] dark:border-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_10px_28px_rgba(15,23,42,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_12px_32px_rgba(0,0,0,0.45)] pl-3 pr-2 sm:pl-5 sm:pr-2.5`}
          >
          {/* Left: Brand + Optional Space Switcher (ONLY when hasSharedSpaces) */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setActiveModule(visibleModules[0] ?? "overview")}
              className="shrink-0 inline-flex items-center rounded-full pr-1 cursor-pointer"
              aria-label="Ir para o painel inicial Creative Life"
            >
              {!isSandbox && hasSharedSpaces ? (
                <>
                  <BrandLogo compact className="sm:hidden" />
                  <BrandLogo className="hidden sm:inline-flex" />
                </>
              ) : (
                <BrandLogo />
              )}
            </button>

            {!isSandbox && hasSharedSpaces && (
              <div className="relative" ref={spaceMenuRef}>
                <button
                  type="button"
                  onClick={() => setSpaceMenuOpen((v) => !v)}
                  aria-expanded={spaceMenuOpen}
                  aria-haspopup="menu"
                  title={
                    activeSharedWorkspace
                      ? `Espaço de ${activeSharedWorkspace.ownerName}`
                      : "Meu Espaço"
                  }
                  className="inline-flex h-8 max-w-[104px] sm:max-w-[128px] xl:max-w-[152px] items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 text-xs font-display font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      isViewingSharedWorkspace
                        ? "bg-[var(--accent-lime-fill)]"
                        : "bg-[var(--accent-purple)]"
                    }`}
                  />
                  <span className="truncate">
                    {activeSharedWorkspace
                      ? activeSharedWorkspace.ownerName
                      : "Meu Espaço"}
                  </span>
                  <ChevronDown
                    className={`h-3 w-3 shrink-0 text-[var(--text-secondary)] transition-transform ${
                      spaceMenuOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                <AnimatePresence>
                  {spaceMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.16 }}
                      role="menu"
                      className="absolute left-0 top-full mt-3 z-50 w-64 rounded-2xl rim-light bg-[var(--surface-popover)] backdrop-blur-2xl border border-[var(--border-strong)] p-2 shadow-2xl space-y-1"
                    >
                      <p className="px-2.5 pt-1 pb-1 text-[10px] font-display font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        Alternar espaço
                      </p>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setSpaceMenuOpen(false);
                          switchWorkspace(null);
                        }}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                          !isViewingSharedWorkspace
                            ? "bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--text-primary)] font-semibold"
                            : "text-[var(--text-primary)] hover:bg-[var(--surface-hover)] border border-transparent"
                        }`}
                      >
                        <span className="truncate font-display">Meu Espaço</span>
                        {!isViewingSharedWorkspace && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-lime-text)]" />
                        )}
                      </button>

                      <div className="border-t border-[var(--border-glass)] pt-1 space-y-1">
                        {sharedWithMe.map((space) => {
                          const isCurrent =
                            activeSharedWorkspace?.ownerId === space.ownerId;
                          const isLeaving = leavingShareId === space.shareId;
                          return (
                            <div
                              key={space.shareId}
                              className={`flex items-center gap-1 rounded-xl border px-1.5 py-1 transition-colors ${
                                isCurrent
                                  ? "bg-[var(--accent-lime-soft)] border-[var(--accent-lime-border)]"
                                  : "border-transparent hover:bg-[var(--surface-hover)]"
                              }`}
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setSpaceMenuOpen(false);
                                  switchWorkspace(space.ownerId);
                                }}
                                className="flex-1 min-w-0 px-1.5 py-1 text-left cursor-pointer"
                              >
                                <p className="truncate font-display text-xs font-semibold text-[var(--text-primary)]">
                                  Espaço de {space.ownerName}
                                </p>
                                <p className="text-[10px] text-[var(--text-secondary)]">
                                  {space.role === "editor"
                                    ? "Edição"
                                    : "Leitura"}{" "}
                                  · {space.allowedModules.length}{" "}
                                  {space.allowedModules.length === 1
                                    ? "área"
                                    : "áreas"}
                                </p>
                              </button>
                              <button
                                type="button"
                                disabled={isLeaving}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleLeaveSharedSpace(
                                    space.shareId,
                                    space.ownerId
                                  );
                                }}
                                title={`Sair do espaço de ${space.ownerName}`}
                                aria-label={`Sair do espaço de ${space.ownerName}`}
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/10 hover:text-red-500 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {isLeaving ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <LogOut className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* Center: Clean Desktop Module Tabs (zero inner rectangle/border) */}
          <nav
            aria-label="Navegação principal"
            className={
              isCollabHeader
                ? "hidden lg:flex items-center gap-0.5 xl:gap-1"
                : "hidden lg:flex items-center gap-1"
            }
          >
            {visibleModules.map((id) => {
              const isActive = activeModule === id;
              const Icon = MODULE_ICONS[id];
              const meta = MODULE_METADATA[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveModule(id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative flex items-center gap-1 ${
                    isCollabHeader
                      ? "px-2 xl:px-2.5 py-1.5 text-xs"
                      : "xl:gap-1.5 px-2.5 xl:px-3 py-1.5 text-xs xl:text-[13px]"
                  } rounded-full font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "text-[#09090B]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId={
                        isSandbox ? "sandboxActiveNavPill" : "activeNavPill"
                      }
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute inset-0 rounded-full bg-[#B8FF00] lime-glow"
                    />
                  )}
                  <Icon
                    className={`${
                      isCollabHeader ? "hidden" : "hidden xl:block"
                    } relative z-10 h-3.5 w-3.5 shrink-0 ${
                      isActive
                        ? "text-[#09090B]"
                        : "text-[var(--text-secondary)]"
                    }`}
                  />
                  <span className="relative z-10 font-display font-semibold">
                    {meta.shortLabel}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right: Presence + ReadOnly + Activity + Share + Streak + Theme + Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Online Presence Avatars (ONLY when onlinePeers.length > 0) */}
            {!isSandbox && onlinePeers.length > 0 && (
              <div
                className="hidden xl:flex items-center -space-x-2 pr-0.5"
                aria-label="Colaboradores online agora"
              >
                {onlinePeers.slice(0, 2).map((peer) => {
                  const modMeta =
                    MODULE_METADATA[peer.activeModule as ModuleId] ??
                    MODULE_METADATA.overview;
                  const tooltip = `${peer.name} · Online em ${modMeta.shortLabel}`;
                  return (
                    <span
                      key={peer.userId}
                      tabIndex={0}
                      title={tooltip}
                      aria-label={tooltip}
                      className="group relative flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--bg-canvas)] bg-[var(--accent-purple-soft)] font-display text-[10px] font-bold text-[var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime-fill)]"
                    >
                      {peer.initials}
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-0.5 -right-0.5 flex h-2.5 w-2.5 items-center justify-center"
                      >
                        <span className="absolute inline-flex h-full w-full rounded-full bg-[#22C55E]/75 animate-ping motion-reduce:animate-none" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-canvas)] bg-[#22C55E]" />
                      </span>
                      <span
                        role="tooltip"
                        className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity absolute left-1/2 -translate-x-1/2 top-full mt-2 whitespace-nowrap rounded-lg bg-[var(--surface-popover)] backdrop-blur-xl border border-[var(--border-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] shadow-xl z-50"
                      >
                        {tooltip}
                      </span>
                    </span>
                  );
                })}
                {onlinePeers.length > 2 && (
                  <span
                    title={`Mais ${onlinePeers.length - 2} colaboradores online`}
                    className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--bg-canvas)] bg-[var(--surface-subtle)] font-display text-[10px] font-bold text-[var(--text-secondary)]"
                  >
                    +{onlinePeers.length - 2}
                  </span>
                )}
              </div>
            )}

            {/* Read-Only Pill (ONLY when viewing shared space in viewer role, desktop xl+) */}
            {!isSandbox && isViewingSharedWorkspace && isReadOnly && (
              <span
                title="Você está visualizando este espaço em Modo Leitura"
                className="hidden xl:inline-flex items-center gap-1 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-display font-semibold text-[var(--text-secondary)]"
              >
                <Eye className="h-3 w-3 text-[var(--accent-lime-text)]" />
                <span>Leitura</span>
              </span>
            )}

            {/* Recent Activity Popover (ONLY when hasCollaborators) */}
            {!isSandbox && hasCollaborators && <RecentActivityPopover />}

            {/* Share Workspace Button (discreet frosted glass pill, available for signed-in owner) */}
            {showShareButton && (
              <button
                type="button"
                onClick={() => setIsShareModalOpen(true)}
                aria-label="Compartilhar espaço"
                title="Compartilhar espaço"
                className={`relative ${
                  isCollabHeader ? "hidden sm:flex" : "flex"
                } h-9 items-center justify-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] ${
                  isCollabHeader ? "px-2.5" : "px-2.5 xl:px-3"
                } text-xs font-display font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer`}
              >
                <Users className="h-3.5 w-3.5 shrink-0" />
                <span className={isCollabHeader ? "hidden" : "hidden xl:inline"}>
                  Compartilhar
                </span>
                {pendingInvitesForMe.length > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[var(--accent-lime-fill)]"
                  />
                )}
              </button>
            )}

            {visibleModules.includes("habits") && (
              <button
                type="button"
                onClick={() => setActiveModule("habits")}
                title="Sequência atual de consistência"
                className="flex items-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] border border-[var(--accent-purple-border)] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-purple)] cursor-pointer"
              >
                <Flame className="h-3.5 w-3.5 text-[var(--accent-lime-text)] shrink-0" />
                <span className="tabular-nums font-display font-bold">
                  {streakStats.currentStreak}
                </span>
                <span
                  className={`${
                    isCollabHeader ? "hidden" : "hidden xl:inline"
                  } text-[var(--text-secondary)] font-normal`}
                >
                  {streakStats.currentStreak === 1 ? "dia" : "dias"}
                </span>
              </button>
            )}

            {!isSandbox && (
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Alternar modo claro e escuro"
                title={
                  theme === "dark"
                    ? "Mudar para modo claro"
                    : "Mudar para modo escuro"
                }
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            )}

            {/* Profile Avatar + Strictly Absolute Popover */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => {
                  if (menuOpen) {
                    closeMenu();
                  } else {
                    setMenuOpen(true);
                  }
                }}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Menu do perfil"
                className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] font-display text-xs font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-lime-border)] cursor-pointer"
              >
                {showAvatarPhoto && authAvatarUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={authAvatarUrl}
                    alt={userName}
                    referrerPolicy="no-referrer"
                    onError={() => setFailedAvatarUrl(authAvatarUrl)}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  initials
                )}
              </button>

              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.16 }}
                    role="menu"
                    className="absolute right-0 top-full mt-3 z-50 w-64 rounded-2xl rim-light bg-[var(--surface-popover)] backdrop-blur-2xl border border-[var(--border-strong)] p-2 shadow-2xl"
                  >
                    {isSandbox ? (
                      <div className="p-2 space-y-3 text-left">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-purple-text)]">
                            Modo demonstração
                          </p>
                          <p className="mt-0.5 font-display text-sm font-bold text-[var(--text-primary)] truncate">
                            {userName}
                          </p>
                          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                            Você está no modo demonstração. Crie sua conta
                            gratuita para salvar e sincronizar seus dados na
                            nuvem.
                          </p>
                        </div>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            closeMenu();
                            onRequestSignUp?.();
                          }}
                          className="w-full rounded-xl bg-[#B8FF00] hover:bg-[#c5ff29] px-3.5 py-2 font-display text-xs font-semibold text-[#09090B] lime-glow transition-colors cursor-pointer"
                        >
                          Criar conta para salvar
                        </button>
                      </div>
                    ) : (
                      <>
                    <div className="px-3 py-2.5 border-b border-[var(--border-glass)]">
                      {!authEmail && (
                        <p className="text-xs text-[var(--text-secondary)]">
                          Espaço pessoal
                        </p>
                      )}
                      <p className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
                        {userName}
                      </p>
                      {authEmail && (
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)] truncate">
                          {authEmail}
                        </p>
                      )}

                      {user && (
                        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium">
                          {syncStatus === "synced" && (
                            <>
                              <span className="relative inline-flex items-center text-emerald-600 dark:text-emerald-400">
                                <Cloud className="h-3.5 w-3.5" />
                                <Check className="h-2 w-2 -ml-1.5 mt-1 stroke-[3]" />
                              </span>
                              <span className="text-emerald-700 dark:text-emerald-300">
                                Sincronizado na nuvem
                              </span>
                            </>
                          )}
                          {syncStatus === "saving" && (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-purple-text)]" />
                              <span className="text-[var(--text-secondary)]">
                                Salvando...
                              </span>
                            </>
                          )}
                          {syncStatus === "offline" && (
                            <button
                              type="button"
                              onClick={() => void retryCloudSync()}
                              title="Clique para tentar sincronizar novamente com a nuvem"
                              className="inline-flex items-center gap-1.5 cursor-pointer hover:opacity-85 transition-opacity"
                            >
                              <CloudOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                              <span className="text-amber-700 dark:text-amber-300">
                                Modo offline · Tentar sincronizar
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="py-1.5 space-y-1">
                      {showShareButton && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            closeMenu();
                            setIsShareModalOpen(true);
                          }}
                          className="w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <Users className="h-4 w-4 text-[var(--accent-lime-text)]" />
                            <span>Compartilhar espaço</span>
                          </span>
                          {pendingInvitesForMe.length > 0 && (
                            <span className="rounded-full bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] px-1.5 py-0.5 text-[10px] font-display font-bold text-[var(--accent-lime-text)]">
                              {pendingInvitesForMe.length}
                            </span>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          closeMenu();
                          setIsAccountModalOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
                      >
                        <ShieldCheck className="h-4 w-4 text-[var(--accent-lime-text)]" />
                        <span>Minha conta e segurança</span>
                      </button>

                      {canInstall && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={async () => {
                            closeMenu();
                            if (hasNativePrompt) {
                              await promptInstall();
                            } else if (isIosSafari) {
                              setIosInstallOpen(true);
                            }
                          }}
                          className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          <Download className="h-4 w-4 text-[var(--accent-purple-text)]" />
                          <span>Instalar aplicativo</span>
                        </button>
                      )}

                      {!isViewingSharedWorkspace && (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              closeMenu();
                              setIsSettingsOpen(true);
                            }}
                            className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
                          >
                            <Settings2 className="h-4 w-4 text-[var(--accent-lime-text)]" />
                            <span>Configurações e módulos</span>
                          </button>

                          {!confirmReset ? (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => setConfirmReset(true)}
                              className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[var(--text-secondary)] transition-colors hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <RotateCcw className="h-4 w-4" />
                              <span>Resetar conta</span>
                            </button>
                          ) : (
                            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-2.5">
                              <p className="text-xs text-[var(--text-primary)]">
                                {user
                                  ? "Apagar todos os dados e reiniciar onboarding?"
                                  : "Apagar todos os dados locais e reiniciar onboarding?"}
                              </p>
                              <div className="mt-2 flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    closeMenu();
                                    await resetAccount();
                                  }}
                                  className="flex-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmReset(false)}
                                  className="flex-1 rounded-lg border border-[var(--border-strong)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {user && (
                      <div className="border-t border-[var(--border-glass)] pt-1.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={async () => {
                            closeMenu();
                            await signOut();
                          }}
                          className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-red-600 dark:text-red-400 transition-colors hover:bg-red-500/10 cursor-pointer"
                        >
                          <LogOut className="h-4 w-4" />
                          <span>Sair da conta</span>
                        </button>
                      </div>
                    )}
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
          </div>
        </div>
      </header>

      {!isSandbox && (
        <GlassModal
          open={iosInstallOpen}
          onClose={() => setIosInstallOpen(false)}
          title="Instalar no iPhone / iPad"
          description="Adicione o Creative Life à Tela de Início para abrir em tela cheia."
          maxWidthClass="max-w-md"
        >
          <div className="space-y-3">
            <div className="flex items-start gap-3 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]">
                <Share className="h-4 w-4" />
              </span>
              <div className="text-sm leading-relaxed text-[var(--text-primary)]">
                <p className="font-display font-semibold">1. Toque em Compartilhar</p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Toque no ícone Compartilhar na barra inferior do Safari.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]">
                <PlusSquare className="h-4 w-4" />
              </span>
              <div className="text-sm leading-relaxed text-[var(--text-primary)]">
                <p className="font-display font-semibold">
                  2. Adicionar à Tela de Início
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Role o menu, toque em &ldquo;Adicionar à Tela de Início&rdquo;
                  e confirme tocando em &ldquo;Adicionar&rdquo;.
                </p>
              </div>
            </div>

            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => setIosInstallOpen(false)}
                className="rounded-full border border-black/10 bg-[#B8FF00] hover:bg-[#c5ff29] px-5 py-2 font-display text-xs font-semibold text-[#09090B] transition-colors cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        </GlassModal>
      )}
    </>
  );
}
