"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Archive,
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
  FolderPlus,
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
import {
  canInviteTeamMembers,
  TEAM_ROLE_LABELS,
} from "@/lib/collaboration/roles";
import type { TeamWorkspaceSummary } from "@/lib/collaboration/types";
import { MODULE_METADATA, type ModuleId } from "@/lib/storage";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { GlassModal } from "@/components/ui/GlassModal";
import { UserAvatar } from "@/components/ui/UserAvatar";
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
    activeTeams,
    archivedTeams,
    pendingTeamInvites,
    activeTeam,
    switchTeam,
    isViewingTeam,
    isTeamArchived,
    activeTeamRole,
    isReadOnly,
    hasAnyTeams,
    isCollaborativeSpace,
    onlinePeers,
    updateTeamBoard,
    removeTeamMember,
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
  const [leaveTeamConfirm, setLeaveTeamConfirm] =
    useState<TeamWorkspaceSummary | null>(null);
  const [isLeavingTeam, setIsLeavingTeam] = useState(false);
  const [reactivatingTeamId, setReactivatingTeamId] = useState<string | null>(
    null
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [iosInstallOpen, setIosInstallOpen] = useState(false);
  const [scrollHidden, setScrollHidden] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const spaceMenuRef = useRef<HTMLDivElement>(null);
  const lastScrollYRef = useRef(0);

  const isHidden = isSandbox
    ? false
    : scrollHidden &&
      !menuOpen &&
      !spaceMenuOpen &&
      !leaveTeamConfirm &&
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

  const isCollabHeader = !isSandbox && (hasAnyTeams || isCollaborativeSpace);
  const showShareButton =
    !isSandbox &&
    isSupabaseEnabled &&
    Boolean(user) &&
    (!isViewingTeam || canInviteTeamMembers(activeTeamRole));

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

  const handleConfirmLeaveTeam = async () => {
    if (!leaveTeamConfirm || isLeavingTeam) return;
    setIsLeavingTeam(true);
    try {
      await removeTeamMember(leaveTeamConfirm.id, "me");
      setLeaveTeamConfirm(null);
    } finally {
      setIsLeavingTeam(false);
    }
  };

  const handleReactivateTeam = async (teamId: string) => {
    setReactivatingTeamId(teamId);
    try {
      await updateTeamBoard(teamId, { status: "active" });
      setSpaceMenuOpen(false);
      switchTeam(teamId);
    } finally {
      setReactivatingTeamId(null);
    }
  };

  const handleOpenCreateTeam = () => {
    setSpaceMenuOpen(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("cl:open-create-team"));
    } else {
      setIsShareModalOpen(true);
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
          {/* Left: Brand + Optional Space Switcher (ONLY when hasAnyTeams) */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setActiveModule(visibleModules[0] ?? "overview")}
              className="shrink-0 inline-flex items-center rounded-full pr-1 cursor-pointer"
              aria-label="Ir para o painel inicial Creative Life"
            >
              {!isSandbox && hasAnyTeams ? (
                <>
                  <BrandLogo compact className="sm:hidden" />
                  <BrandLogo className="hidden sm:inline-flex" />
                </>
              ) : (
                <BrandLogo />
              )}
            </button>

            {!isSandbox && hasAnyTeams && (
              <div className="relative" ref={spaceMenuRef}>
                <button
                  type="button"
                  onClick={() => setSpaceMenuOpen((v) => !v)}
                  aria-expanded={spaceMenuOpen}
                  aria-haspopup="menu"
                  title={activeTeam ? activeTeam.name : "Meu Espaço"}
                  className="inline-flex h-8 max-w-[92px] sm:max-w-[128px] xl:max-w-[152px] items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 text-xs font-display font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      isTeamArchived
                        ? "bg-amber-400"
                        : isViewingTeam
                          ? "bg-[var(--accent-lime-fill)]"
                          : "bg-[var(--accent-purple)]"
                    }`}
                  />
                  <span className="truncate">
                    {activeTeam ? activeTeam.name : "Meu Espaço"}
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
                      className="absolute left-0 top-full mt-3 z-50 w-72 rounded-2xl bg-white/95 dark:bg-[#0B0D14]/95 backdrop-blur-xl border border-black/[0.10] dark:border-white/[0.10] shadow-[0_20px_50px_rgba(15,23,42,0.18)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.75)] p-2 space-y-1.5"
                    >
                      <p className="px-2.5 pt-1 text-[11px] font-display font-medium text-[var(--text-secondary)]">
                        Pessoal
                      </p>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setSpaceMenuOpen(false);
                          switchTeam(null);
                        }}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                          !isViewingTeam
                            ? "bg-black/[0.05] dark:bg-white/[0.07] text-[var(--text-primary)] font-semibold"
                            : "text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              !isViewingTeam
                                ? "bg-[var(--accent-lime-fill)]"
                                : "bg-black/15 dark:bg-white/20"
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="truncate font-display font-semibold">
                              Meu Espaço
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)] font-normal">
                              Individual
                            </p>
                          </div>
                        </div>
                        {!isViewingTeam && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[var(--text-primary)]" />
                        )}
                      </button>

                      {activeTeams.length > 0 && (
                        <div className="border-t border-black/[0.06] dark:border-white/[0.06] pt-1.5 space-y-1">
                          <p className="px-2.5 text-[11px] font-display font-medium text-[var(--text-secondary)]">
                            Equipes
                          </p>
                          {activeTeams.map((team) => {
                            const isCurrent = activeTeam?.id === team.id;
                            const isNonOwner = team.myRole !== "owner";
                            return (
                              <div
                                key={team.id}
                                className={`flex items-center gap-1 rounded-xl px-1.5 py-1 transition-colors ${
                                  isCurrent
                                    ? "bg-black/[0.05] dark:bg-white/[0.07]"
                                    : "hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
                                }`}
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setSpaceMenuOpen(false);
                                    switchTeam(team.id);
                                  }}
                                  className="flex-1 min-w-0 flex items-center gap-2 px-1 py-1 text-left cursor-pointer"
                                >
                                  <span
                                    className={`h-2 w-2 shrink-0 rounded-full ${
                                      isCurrent
                                        ? "bg-[var(--accent-lime-fill)]"
                                        : "bg-black/15 dark:bg-white/20"
                                    }`}
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate font-display text-xs font-semibold text-[var(--text-primary)]">
                                      {team.name}
                                    </p>
                                    <p className="text-[11px] text-[var(--text-secondary)]">
                                      {TEAM_ROLE_LABELS[team.myRole]} ·{" "}
                                      {team.myAllowedModules.length}{" "}
                                      {team.myAllowedModules.length === 1
                                        ? "área"
                                        : "áreas"}
                                    </p>
                                  </div>
                                </button>
                                {isCurrent && !isNonOwner && (
                                  <Check className="mr-1.5 h-3.5 w-3.5 shrink-0 text-[var(--text-primary)]" />
                                )}
                                {isNonOwner && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSpaceMenuOpen(false);
                                      setLeaveTeamConfirm(team);
                                    }}
                                    title={`Sair do quadro ${team.name}`}
                                    aria-label={`Sair do quadro ${team.name}`}
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/10 hover:text-red-500 transition-colors cursor-pointer"
                                  >
                                    <LogOut className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {archivedTeams.length > 0 && (
                        <div className="border-t border-black/[0.06] dark:border-white/[0.06] pt-1.5 space-y-1">
                          <p className="px-2.5 text-[11px] font-display font-medium text-[var(--text-secondary)]">
                            Salvos
                          </p>
                          {archivedTeams.map((team) => {
                            const isCurrent = activeTeam?.id === team.id;
                            const isReactivating =
                              reactivatingTeamId === team.id;
                            return (
                              <div
                                key={team.id}
                                className={`flex items-center gap-1 rounded-xl px-1.5 py-1 transition-colors ${
                                  isCurrent
                                    ? "bg-black/[0.05] dark:bg-white/[0.07]"
                                    : "hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
                                }`}
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setSpaceMenuOpen(false);
                                    switchTeam(team.id);
                                  }}
                                  className="flex-1 min-w-0 flex items-center gap-2 px-1 py-1 text-left cursor-pointer"
                                >
                                  <Archive className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                                  <div className="min-w-0">
                                    <p className="truncate font-display text-xs font-semibold text-[var(--text-primary)]">
                                      {team.name}
                                    </p>
                                    <p className="text-[10px] text-[var(--text-secondary)]">
                                      Salvo
                                    </p>
                                  </div>
                                </button>
                                {team.myRole === "owner" && (
                                  <button
                                    type="button"
                                    disabled={isReactivating}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleReactivateTeam(team.id);
                                    }}
                                    title={`Reativar quadro ${team.name}`}
                                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-2.5 py-1 text-[10px] font-display font-semibold text-[var(--text-primary)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    {isReactivating ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <RotateCcw className="h-3 w-3" />
                                    )}
                                    <span>Reativar</span>
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="border-t border-black/[0.06] dark:border-white/[0.06] pt-1.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleOpenCreateTeam}
                          className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-left font-display text-xs font-semibold text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                        >
                          <FolderPlus className="h-3.5 w-3.5 shrink-0 text-[var(--accent-lime-text)]" />
                          <span>Novo quadro de equipe</span>
                        </button>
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
                  className={`relative h-8 flex items-center gap-1 ${
                    isCollabHeader
                      ? "px-2 xl:px-2.5 text-xs"
                      : "xl:gap-1.5 px-2.5 xl:px-3 text-xs xl:text-[13px]"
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
                      className="absolute inset-0 rounded-full bg-[#B8FF00]"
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
            {/* Online Presence Avatars (ONLY when onlinePeers.length > 0, exact h-8 w-8 32px diameter) */}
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
                      className="group relative inline-flex h-8 w-8 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime-fill)]"
                    >
                      <UserAvatar
                        name={peer.name}
                        avatarUrl={peer.avatarUrl}
                        size="nav"
                        className="ring-2 ring-[var(--bg-canvas)]"
                      />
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
                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--bg-canvas)] bg-[var(--surface-subtle)] font-display text-[11px] font-bold text-[var(--text-secondary)]"
                  >
                    +{onlinePeers.length - 2}
                  </span>
                )}
              </div>
            )}

            {/* Read-Only Pill (ONLY when viewing Team in Member role or Archived, desktop xl+) */}
            {!isSandbox && isViewingTeam && isReadOnly && (
              <span
                title={
                  isTeamArchived
                    ? "Quadro salvo em modo consulta"
                    : "Você está visualizando este quadro como Membro (somente leitura)"
                }
                className="hidden xl:inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 text-[11px] font-display font-semibold text-[var(--text-secondary)]"
              >
                {isTeamArchived ? (
                  <Archive className="h-3 w-3 text-amber-500" />
                ) : (
                  <Eye className="h-3 w-3 text-[var(--accent-lime-text)]" />
                )}
                <span>{isTeamArchived ? "Arquivado" : "Membro"}</span>
              </span>
            )}

            {/* Recent Activity Popover (ONLY when isCollaborativeSpace) */}
            {!isSandbox && isCollaborativeSpace && <RecentActivityPopover />}

            {/* Share / Team Boards Button (matches 0 dias translucent pill height & finish) */}
            {showShareButton && (
              <button
                type="button"
                onClick={() => setIsShareModalOpen(true)}
                aria-label="Quadros de equipe e compartilhamento"
                title="Quadros de equipe e compartilhamento"
                className={`relative ${
                  isCollabHeader ? "hidden sm:flex" : "flex"
                } h-8 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] border border-[var(--accent-purple-border)] hover:border-[var(--accent-purple)] ${
                  isCollabHeader ? "px-2.5" : "px-2.5 sm:px-3"
                } text-xs font-display font-semibold text-[var(--text-primary)] transition-colors cursor-pointer`}
              >
                <Users className="h-3.5 w-3.5 text-[var(--accent-lime-text)] shrink-0" />
                <span className={isCollabHeader ? "hidden" : "hidden xl:inline"}>
                  Compartilhar
                </span>
                {pendingTeamInvites.length > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 right-1 h-2 w-2 rounded-full bg-[var(--accent-lime-fill)]"
                  />
                )}
              </button>
            )}

            {visibleModules.includes("habits") && (
              <button
                type="button"
                onClick={() => setActiveModule("habits")}
                title="Sequência atual de consistência"
                className="flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] border border-[var(--accent-purple-border)] px-2.5 sm:px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-purple)] cursor-pointer"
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
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            )}

            {/* Profile Avatar (exact h-8 w-8 32px diameter matching neighboring buttons) */}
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
                className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full transition-opacity hover:opacity-90 cursor-pointer"
              >
                <UserAvatar
                  name={userName}
                  avatarUrl={!isSandbox ? authAvatarUrl : null}
                  size="nav"
                />
              </button>

              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.16 }}
                    role="menu"
                    className="absolute right-0 top-full mt-3 z-50 w-64 rounded-2xl bg-white/95 dark:bg-[#0B0D14]/95 backdrop-blur-xl border border-black/[0.10] dark:border-white/[0.10] p-2 shadow-[0_20px_50px_rgba(15,23,42,0.18)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.75)]"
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
                          className="w-full rounded-xl bg-[#B8FF00] hover:bg-[#b5f226] px-3.5 py-2 font-display text-xs font-semibold text-[#09090B] transition-colors cursor-pointer"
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
                            <span>Quadros de equipe</span>
                          </span>
                          {pendingTeamInvites.length > 0 && (
                            <span className="rounded-full bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] px-1.5 py-0.5 text-[10px] font-display font-bold text-[var(--accent-lime-text)]">
                              {pendingTeamInvites.length}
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

                      {!isViewingTeam && (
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
          open={Boolean(leaveTeamConfirm)}
          onClose={() => {
            if (!isLeavingTeam) setLeaveTeamConfirm(null);
          }}
          dismissible={!isLeavingTeam}
          title="Sair do quadro de equipe"
          maxWidthClass="max-w-md"
        >
          {leaveTeamConfirm && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Deseja sair do quadro{" "}
                <strong className="text-[var(--text-primary)]">
                  {leaveTeamConfirm.name}
                </strong>
                ? Você precisará de um novo convite para voltar a acessá-lo.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isLeavingTeam}
                  onClick={() => setLeaveTeamConfirm(null)}
                  className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 font-display text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isLeavingTeam}
                  onClick={() => void handleConfirmLeaveTeam()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-red-600 hover:bg-red-500 px-4 py-2 font-display text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isLeavingTeam && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Sair do quadro</span>
                </button>
              </div>
            </div>
          )}
        </GlassModal>
      )}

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
                className="rounded-full border border-black/10 bg-[#B8FF00] hover:bg-[#b5f226] px-5 py-2 font-display text-xs font-semibold text-[#09090B] transition-colors cursor-pointer"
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
