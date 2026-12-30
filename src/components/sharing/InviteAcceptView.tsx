"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Loader2,
  LogOut,
  Mail,
  Moon,
  Pencil,
  ShieldCheck,
  Sun,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { supabase } from "@/lib/supabase";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { InteractiveBackground } from "@/components/ui/InteractiveBackground";
import { UserAvatar } from "@/components/ui/UserAvatar";
import {
  ACTIVE_TEAM_ID_KEY,
  ACTIVE_WORKSPACE_OWNER_KEY,
  isValidInviteToken,
  POST_AUTH_REDIRECT_KEY,
  sanitizeInviteRedirectPath,
  SHARE_ROLE_LABELS,
  SHAREABLE_MODULE_LABELS,
  type InvitePreview,
} from "@/lib/collaboration/types";
import {
  isValidTeamRole,
  TEAM_ROLE_LABELS,
} from "@/lib/collaboration/roles";

interface InviteAcceptViewProps {
  token: string;
}

interface AcceptResponse {
  ok: boolean;
  inviteKind?: "team" | "legacy";
  teamId?: string;
  teamName?: string;
  ownerId?: string;
  ownerName?: string;
  error?: string;
}

function getInviteRoleLabel(role: InvitePreview["role"]): string {
  if (isValidTeamRole(role)) {
    return TEAM_ROLE_LABELS[role];
  }
  return SHARE_ROLE_LABELS[role];
}

export function InviteAcceptView({ token }: InviteAcceptViewProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { user, authEmail, authDisplayName, isAuthLoading, signOut } =
    useAuth();
  const isLight = theme === "light";

  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [loadState, setLoadState] = useState<
    "loading" | "ready" | "not_found" | "error"
  >("loading");
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isAccepting, setIsAccepting] = useState(false);
  const [acceptSuccessName, setAcceptSuccessName] = useState<string | null>(
    null
  );
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [isEmailMismatch, setIsEmailMismatch] = useState(false);
  const [isSwitchingAccount, setIsSwitchingAccount] = useState(false);

  const autoAcceptTriggeredRef = useRef(false);

  // Load safe public preview of invite token
  useEffect(() => {
    let cancelled = false;

    async function fetchPreview() {
      if (!isValidInviteToken(token)) {
        if (!cancelled) {
          setLoadState("not_found");
          setLoadError("Este link de convite é inválido ou está incompleto.");
        }
        return;
      }

      try {
        const res = await fetch(
          `/api/shares/invite/${encodeURIComponent(token)}`,
          { cache: "no-store" }
        );
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          invite?: InvitePreview;
          error?: string;
        } | null;

        if (cancelled) return;

        if (!res.ok || !data?.ok || !data.invite) {
          if (res.status === 404 || res.status === 400) {
            setLoadState("not_found");
            setLoadError(
              data?.error || "Este convite não foi encontrado ou expirou."
            );
          } else {
            setLoadState("error");
            setLoadError(
              data?.error || "Não foi possível carregar o convite agora."
            );
          }
          return;
        }

        setInvite(data.invite);
        setLoadState("ready");
      } catch {
        if (!cancelled) {
          setLoadState("error");
          setLoadError("Falha de conexão ao verificar o convite.");
        }
      }
    }

    void fetchPreview();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleOpenAuth = useCallback(
    (mode: "login" | "signup") => {
      const safeTargetPath = sanitizeInviteRedirectPath(`/convite/${token}`);
      if (!safeTargetPath) {
        router.push(`/?auth=${mode}`);
        return;
      }
      if (typeof window !== "undefined") {
        try {
          window.sessionStorage.setItem(POST_AUTH_REDIRECT_KEY, safeTargetPath);
          window.localStorage.setItem(POST_AUTH_REDIRECT_KEY, safeTargetPath);
        } catch {
          // Ignore storage restrictions
        }
      }
      router.push(
        `/?auth=${mode}&next=${encodeURIComponent(safeTargetPath)}`
      );
    },
    [router, token]
  );

  const inviteOwnerName = invite?.ownerName ?? null;

  const handleAcceptInvite = useCallback(async () => {
    if (isAccepting || !supabase) return;
    setIsAccepting(true);
    setAcceptError(null);
    setIsEmailMismatch(false);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;

      if (!accessToken) {
        setIsAccepting(false);
        setAcceptError(
          "Sua sessão expirou. Entre novamente na sua conta para aceitar."
        );
        return;
      }

      const res = await fetch(
        `/api/shares/invite/${encodeURIComponent(token)}/accept`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      const data = (await res.json().catch(() => null)) as AcceptResponse | null;

      if (!res.ok || !data?.ok || (!data.teamId && !data.ownerId)) {
        setIsAccepting(false);
        if (res.status === 403) {
          setIsEmailMismatch(true);
        }
        setAcceptError(
          data?.error || "Não foi possível aceitar este convite."
        );
        return;
      }

      if (data.teamId) {
        const acceptedTeamId = data.teamId;
        if (typeof window !== "undefined") {
          try {
            window.sessionStorage.setItem(ACTIVE_TEAM_ID_KEY, acceptedTeamId);
            window.localStorage.setItem(ACTIVE_TEAM_ID_KEY, acceptedTeamId);
            window.sessionStorage.removeItem(POST_AUTH_REDIRECT_KEY);
            window.localStorage.removeItem(POST_AUTH_REDIRECT_KEY);
          } catch {
            // Ignore storage restrictions
          }
        }
        setAcceptSuccessName(data.teamName || inviteOwnerName || "quadro");
        router.replace(`/?team=${encodeURIComponent(acceptedTeamId)}`);
        return;
      }

      const acceptedOwnerId = data.ownerId!;
      if (typeof window !== "undefined") {
        try {
          window.sessionStorage.setItem(
            ACTIVE_WORKSPACE_OWNER_KEY,
            acceptedOwnerId
          );
          window.localStorage.setItem(
            ACTIVE_WORKSPACE_OWNER_KEY,
            acceptedOwnerId
          );
          window.sessionStorage.removeItem(POST_AUTH_REDIRECT_KEY);
          window.localStorage.removeItem(POST_AUTH_REDIRECT_KEY);
        } catch {
          // Ignore storage restrictions
        }
      }

      setAcceptSuccessName(data.ownerName || inviteOwnerName || "espaço");
      router.replace(`/?workspace=${encodeURIComponent(acceptedOwnerId)}`);
    } catch {
      setIsAccepting(false);
      setAcceptError("Falha de conexão ao aceitar o convite. Tente novamente.");
    }
  }, [inviteOwnerName, isAccepting, router, token]);

  // Auto-accept once when returning from login/signup with ?auto=1
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (autoAcceptTriggeredRef.current) return;
    if (loadState !== "ready" || invite?.status !== "pending") return;
    if (isAuthLoading || !user || isAccepting || acceptSuccessName) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get("auto") !== "1") return;

    autoAcceptTriggeredRef.current = true;
    const timer = window.setTimeout(() => {
      void handleAcceptInvite();
    }, 120);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    acceptSuccessName,
    handleAcceptInvite,
    invite?.status,
    isAccepting,
    isAuthLoading,
    loadState,
    user,
  ]);

  const handleSwitchAccount = useCallback(async () => {
    setIsSwitchingAccount(true);
    try {
      await signOut();
      handleOpenAuth("login");
    } finally {
      setIsSwitchingAccount(false);
    }
  }, [handleOpenAuth, signOut]);

  const isPending = invite?.status === "pending";
  const isRevoked = invite?.status === "revoked";
  const isAlreadyAccepted = invite?.status === "accepted";

  return (
    <div className="relative min-h-dvh flex flex-col bg-transparent text-[var(--text-primary)] overflow-x-clip">
      {/* Global Atmospheric Backdrop matching App & Legal pages (zero green glow) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-20 overflow-hidden"
      >
        <div className="atmospheric-beams absolute inset-0" />

        <div
          className="absolute -top-32 -left-36 h-[560px] w-[520px] rounded-full blur-[150px]"
          style={{
            background: isLight
              ? "radial-gradient(circle, rgba(124, 58, 237, 0.13) 0%, rgba(167, 139, 250, 0.05) 50%, transparent 72%)"
              : "radial-gradient(circle, rgba(76, 29, 149, 0.38) 0%, rgba(46, 16, 101, 0.16) 50%, transparent 74%)",
          }}
        />

        <div
          className="absolute -top-44 right-[-12%] h-[480px] w-[540px] rounded-full blur-[155px]"
          style={{
            background: isLight
              ? "radial-gradient(circle, rgba(109, 40, 217, 0.09) 0%, rgba(148, 163, 184, 0.06) 52%, transparent 74%)"
              : "radial-gradient(circle, rgba(76, 29, 149, 0.28) 0%, rgba(46, 16, 101, 0.12) 48%, transparent 74%)",
          }}
        />

        <div
          className="absolute -bottom-56 left-1/2 -translate-x-1/2 h-[420px] w-[760px] rounded-full blur-[160px]"
          style={{
            background: isLight
              ? "radial-gradient(circle, rgba(109, 40, 217, 0.08) 0%, transparent 70%)"
              : "radial-gradient(circle, rgba(46, 16, 101, 0.3) 0%, transparent 72%)",
          }}
        />
      </div>

      <InteractiveBackground />

      {/* Top Glass Pill Navbar */}
      <header className="sticky top-0 z-30 px-4 sm:px-6 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:pt-[calc(1rem+env(safe-area-inset-top))]">
        <div className="mx-auto w-full max-w-3xl">
          <div className="w-full h-[54px] flex items-center justify-between gap-2 rounded-full bg-white/75 dark:bg-[#0B0B10]/80 backdrop-blur-xl border border-black/[0.08] dark:border-white/[0.08] pl-4 pr-2.5 sm:pl-5 sm:pr-2.5">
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
                aria-label={
                  isLight ? "Ativar modo escuro" : "Ativar modo claro"
                }
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {isLight ? (
                  <Moon className="h-4 w-4" />
                ) : (
                  <Sun className="h-4 w-4" />
                )}
              </button>

              <Link
                href="/"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3.5 text-xs font-display font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Início</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Main Centered Invite Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10 sm:py-14 pb-28">
        <section className="glass-surface rim-light w-full max-w-md rounded-2xl p-6 sm:p-8">
          {loadState === "loading" && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col items-center justify-center py-10 text-center gap-3"
            >
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-lime-text)]" />
              <p className="text-sm text-[var(--text-secondary)]">
                Verificando convite...
              </p>
            </div>
          )}

          {(loadState === "not_found" || loadState === "error") && (
            <div className="flex flex-col items-center text-center gap-4 py-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-red-500/25 bg-red-500/10 text-red-500 dark:text-red-400">
                <AlertCircle className="h-5 w-5" />
              </div>

              <div className="space-y-1.5">
                <h1 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
                  Convite indisponível
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {loadError ||
                    "Este link de convite não está mais disponível."}
                </p>
              </div>

              <Link
                href="/"
                className="mt-2 inline-flex h-10 items-center justify-center rounded-xl bg-[#B8FF00] px-5 text-xs font-display font-bold text-[#09090B] hover:brightness-95 transition-all"
              >
                Ir para o Creative Life
              </Link>
            </div>
          )}

          {loadState === "ready" && invite && (
            <div className="space-y-6">
              {/* Header */}
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    name={invite.ownerName}
                    avatarUrl={invite.ownerAvatarUrl}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[10px] font-display font-semibold tracking-wide text-[var(--text-secondary)]">
                      <Users className="h-3 w-3 text-[var(--accent-lime-text)]" />
                      <span>
                        {invite.inviteKind === "team"
                          ? "QUADRO DE EQUIPE"
                          : "CONVITE DE COLABORAÇÃO"}
                      </span>
                    </div>
                    {invite.teamName && (
                      <p className="mt-1 truncate font-display text-sm font-bold text-[var(--text-primary)]">
                        {invite.teamName}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] leading-snug">
                    {invite.teamName
                      ? `${invite.ownerName} convidou você para o quadro "${invite.teamName}"`
                      : `${invite.ownerName} convidou você para colaborar`}
                  </h1>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {isPending
                      ? invite.teamName
                        ? "Aceite o convite para colaborar neste quadro independente. Seu Meu Espaço continua 100% privado."
                        : "Aceite o convite para acessar as áreas compartilhadas deste espaço no Creative Life."
                      : isRevoked
                        ? "Este convite foi revogado ou o quadro foi arquivado."
                        : "Este convite já foi utilizado."}
                  </p>
                </div>
              </div>

              {/* Permission + Modules Summary */}
              <div className="rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Permissão
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-2.5 py-0.5 text-xs font-display font-semibold text-[var(--accent-lime-text)]">
                    {invite.role === "editor" || invite.role === "admin" ? (
                      <Pencil className="h-3 w-3" />
                    ) : (
                      <Eye className="h-3 w-3" />
                    )}
                    <span>{getInviteRoleLabel(invite.role)}</span>
                  </span>
                </div>

                <div className="space-y-2 border-t border-[var(--border-glass)] pt-3">
                  <span className="block text-xs font-medium text-[var(--text-secondary)]">
                    Áreas liberadas ({invite.allowedModules.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {invite.allowedModules.map((mod) => (
                      <span
                        key={mod}
                        className="inline-flex items-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
                      >
                        {SHAREABLE_MODULE_LABELS[mod]}
                      </span>
                    ))}
                  </div>
                </div>

                {invite.requiresEmailMatch && invite.maskedEmail && (
                  <div className="flex items-start gap-2 border-t border-[var(--border-glass)] pt-3 text-xs text-[var(--text-secondary)]">
                    <Mail className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[var(--accent-lime-text)]" />
                    <span>
                      Convite exclusivo para{" "}
                      <strong className="font-semibold text-[var(--text-primary)]">
                        {invite.maskedEmail}
                      </strong>
                      .
                    </span>
                  </div>
                )}
              </div>

              {/* Status or Action Area */}
              {acceptSuccessName ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-3 rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-4 py-3 text-sm text-[var(--text-primary)]"
                >
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--accent-lime-text)]" />
                  <span>
                    Convite aceito! Abrindo o espaço de{" "}
                    <strong className="font-semibold">
                      {acceptSuccessName}
                    </strong>
                    ...
                  </span>
                </div>
              ) : !isPending ? (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3.5 py-3 text-xs text-[var(--text-secondary)]">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                    <span>
                      {isRevoked
                        ? "Peça um novo convite ao proprietário caso ainda precise de acesso."
                        : isAlreadyAccepted
                          ? "Se você já aceitou este convite antes, acesse seu painel para alternar de espaço."
                          : "Este convite não está mais ativo."}
                    </span>
                  </div>
                  <Link
                    href="/"
                    className="flex h-11 w-full items-center justify-center rounded-xl bg-[#B8FF00] px-4 text-xs font-display font-bold text-[#09090B] hover:brightness-95 transition-all"
                  >
                    Abrir Creative Life
                  </Link>
                </div>
              ) : isAuthLoading ? (
                <div className="flex items-center justify-center gap-2 py-3 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-lime-text)]" />
                  <span>Verificando sua sessão...</span>
                </div>
              ) : !user ? (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => handleOpenAuth("signup")}
                    className="flex h-11 w-full items-center justify-center rounded-xl bg-[#B8FF00] px-4 text-sm font-display font-bold text-[#09090B] hover:brightness-95 transition-all cursor-pointer"
                  >
                    Criar conta e aceitar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenAuth("login")}
                    className="flex h-11 w-full items-center justify-center rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-4 text-sm font-display font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    Entrar para aceitar
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent-lime-text)]" />
                      <span className="truncate text-[var(--text-secondary)]">
                        Entrando como{" "}
                        <strong className="font-semibold text-[var(--text-primary)]">
                          {authEmail || authDisplayName || "sua conta"}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {acceptError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-xs text-red-600 dark:text-red-300 space-y-2"
                    >
                      <p className="leading-relaxed">{acceptError}</p>
                      {isEmailMismatch && (
                        <button
                          type="button"
                          onClick={handleSwitchAccount}
                          disabled={isSwitchingAccount}
                          className="inline-flex items-center gap-1.5 font-display font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer disabled:opacity-50"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>
                            {isSwitchingAccount
                              ? "Saindo..."
                              : "Sair e trocar de conta"}
                          </span>
                        </button>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleAcceptInvite}
                    disabled={isAccepting}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B8FF00] px-4 text-sm font-display font-bold text-[#09090B] hover:brightness-95 disabled:opacity-60 transition-all cursor-pointer"
                  >
                    {isAccepting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Aceitando convite...</span>
                      </>
                    ) : (
                      <span>Aceitar convite</span>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
