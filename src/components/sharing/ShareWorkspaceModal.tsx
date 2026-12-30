"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Clapperboard,
  Copy,
  Eye,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  Mail,
  Pencil,
  Target,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { supabase } from "@/lib/supabase";
import { GlassModal } from "@/components/ui/GlassModal";
import { GlassSelect } from "@/components/ui/GlassSelect";
import {
  SHARE_ROLE_LABELS,
  SHAREABLE_MODULE_LABELS,
  type ShareableModuleId,
  type ShareRole,
  type WorkspaceShareItem,
} from "@/lib/collaboration/types";

const MODULE_OPTIONS: {
  id: ShareableModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "week", label: "Agenda", icon: CalendarDays },
  { id: "content", label: "Conteúdo", icon: Clapperboard },
  { id: "goals", label: "Metas", icon: Target },
  { id: "notes", label: "Notas", icon: FileText },
  { id: "habits", label: "Hábitos", icon: CheckCircle2 },
  { id: "reading", label: "Leituras", icon: BookOpen },
];

const ROLE_SELECT_OPTIONS = [
  { value: "viewer", label: "Leitura" },
  { value: "editor", label: "Edição" },
];

function getInitials(label: string): string {
  const clean = label.trim();
  if (!clean) return "CL";
  const parts = clean.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function ShareWorkspaceModal() {
  const {
    isShareModalOpen,
    setIsShareModalOpen,
    myShares,
    pendingInvitesForMe,
    refreshShares,
  } = useCreativeLife();

  const [selectedModules, setSelectedModules] = useState<ShareableModuleId[]>([
    "week",
    "content",
  ]);
  const [role, setRole] = useState<ShareRole>("editor");
  const [email, setEmail] = useState("");
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [isCreatingLink, setIsCreatingLink] = useState(false);
  const [linkCopiedBanner, setLinkCopiedBanner] = useState<string | null>(null);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);
  const [busyShareId, setBusyShareId] = useState<string | null>(null);

  const toggleModule = useCallback((modId: ShareableModuleId) => {
    setErrorMessage(null);
    setSelectedModules((prev) => {
      if (prev.includes(modId)) {
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== modId);
      }
      return [...prev, modId];
    });
  }, []);

  const selectAllModules = useCallback(() => {
    setErrorMessage(null);
    setSelectedModules(MODULE_OPTIONS.map((m) => m.id));
  }, []);

  const resetMinimumModule = useCallback(() => {
    setErrorMessage(null);
    setSelectedModules(["week"]);
  }, []);

  const getToken = useCallback(async (): Promise<string | null> => {
    if (!supabase) return null;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token ?? null;
  }, []);

  const handleEmailInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setCreatedInviteUrl(null);
    setLinkCopiedBanner(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMessage("Informe um endereço de e-mail válido.");
      return;
    }
    if (selectedModules.length === 0) {
      setErrorMessage("Selecione pelo menos uma área para compartilhar.");
      return;
    }

    setIsSendingEmail(true);
    try {
      const token = await getToken();
      if (!token) {
        setErrorMessage("Sessão expirada. Entre novamente para compartilhar.");
        return;
      }

      const res = await fetch("/api/shares", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: "email",
          memberEmail: trimmedEmail,
          role,
          allowedModules: selectedModules,
        }),
      });

      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        inviteUrl?: string;
        error?: string;
      } | null;

      if (!res.ok || !payload?.ok) {
        setErrorMessage(
          payload?.error || "Não foi possível criar o convite agora."
        );
        return;
      }

      setEmail("");
      const fullUrl = payload.inviteUrl
        ? payload.inviteUrl.startsWith("http")
          ? payload.inviteUrl
          : typeof window !== "undefined"
            ? `${window.location.origin}${payload.inviteUrl}`
            : payload.inviteUrl
        : null;
      setCreatedInviteUrl(fullUrl);
      await refreshShares();
    } catch {
      setErrorMessage("Falha de conexão ao criar convite.");
    } finally {
      setIsSendingEmail(false);
    }
  };

  const handleCopyInviteLink = async () => {
    setErrorMessage(null);
    setCreatedInviteUrl(null);

    if (selectedModules.length === 0) {
      setErrorMessage("Selecione pelo menos uma área para compartilhar.");
      return;
    }

    setIsCreatingLink(true);
    try {
      const token = await getToken();
      if (!token) {
        setErrorMessage("Sessão expirada. Entre novamente para gerar link.");
        return;
      }

      const res = await fetch("/api/shares", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: "link",
          role,
          allowedModules: selectedModules,
        }),
      });

      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        inviteUrl?: string;
        error?: string;
      } | null;

      if (!res.ok || !payload?.ok || !payload.inviteUrl) {
        setErrorMessage(
          payload?.error || "Não foi possível gerar o link de convite."
        );
        return;
      }

      const fullUrl = payload.inviteUrl.startsWith("http")
        ? payload.inviteUrl
        : typeof window !== "undefined"
          ? `${window.location.origin}${payload.inviteUrl}`
          : payload.inviteUrl;

      const copied = await copyText(fullUrl);
      setCreatedInviteUrl(fullUrl);
      setLinkCopiedBanner(
        copied
          ? "Link copiado! Envie para quem você deseja convidar."
          : "Link de convite gerado abaixo."
      );
      window.setTimeout(() => setLinkCopiedBanner(null), 3500);
      await refreshShares();
    } catch {
      setErrorMessage("Falha de conexão ao gerar link.");
    } finally {
      setIsCreatingLink(false);
    }
  };

  const handleChangeShareRole = async (
    share: WorkspaceShareItem,
    nextRole: ShareRole
  ) => {
    if (share.role === nextRole) return;
    setBusyShareId(share.id);
    setErrorMessage(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/shares/${encodeURIComponent(share.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: nextRole }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setErrorMessage(
          data?.error || "Não foi possível atualizar a permissão."
        );
        return;
      }
      await refreshShares();
    } catch {
      setErrorMessage("Erro de conexão ao atualizar permissão.");
    } finally {
      setBusyShareId(null);
    }
  };

  const handleRevokeShare = async (shareId: string) => {
    setBusyShareId(shareId);
    setErrorMessage(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/shares/${encodeURIComponent(shareId)}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setErrorMessage(data?.error || "Não foi possível revogar o acesso.");
        return;
      }
      await refreshShares();
    } catch {
      setErrorMessage("Erro de conexão ao revogar acesso.");
    } finally {
      setBusyShareId(null);
    }
  };

  const handleCopyExistingInvite = async (share: WorkspaceShareItem) => {
    if (!share.inviteToken || typeof window === "undefined") return;
    const url = `${window.location.origin}/convite/${share.inviteToken}`;
    const copied = await copyText(url);
    if (copied) {
      setCopiedShareId(share.id);
      window.setTimeout(() => {
        setCopiedShareId((prev) => (prev === share.id ? null : prev));
      }, 2200);
    }
  };

  return (
    <GlassModal
      open={isShareModalOpen}
      onClose={() => setIsShareModalOpen(false)}
      title="Compartilhar espaço"
      description="Escolha exatamente quais áreas liberar e defina o nível de acesso."
      maxWidthClass="max-w-xl"
      bodyClassName="pb-7"
    >
      <div className="space-y-5">
        {/* Pending invites received by the current user */}
        {pendingInvitesForMe.length > 0 && (
          <div className="rounded-xl border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-display font-semibold text-[var(--text-primary)]">
              <UserPlus className="h-3.5 w-3.5 text-[var(--accent-purple-text)]" />
              <span>
                Você tem {pendingInvitesForMe.length}{" "}
                {pendingInvitesForMe.length === 1
                  ? "convite pendente"
                  : "convites pendentes"}
              </span>
            </div>
            <div className="space-y-2">
              {pendingInvitesForMe.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-glass)] bg-[var(--surface-glass)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--text-primary)] truncate">
                      Espaço de {inv.ownerName}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {SHARE_ROLE_LABELS[inv.role]} · {inv.allowedModules.length}{" "}
                      {inv.allowedModules.length === 1 ? "área" : "áreas"}
                    </p>
                  </div>
                  <Link
                    href={`/convite/${inv.inviteToken}`}
                    onClick={() => setIsShareModalOpen(false)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-3 py-1.5 text-[11px] font-display font-bold text-[#09090B] shadow-none transition-colors"
                  >
                    <span>Abrir</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step 1: Allowed Modules */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-display font-semibold text-[var(--text-primary)]">
              Áreas permitidas
            </label>
            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={selectAllModules}
                className="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Selecionar todas
              </button>
              <span className="text-[var(--border-strong)]">·</span>
              <button
                type="button"
                onClick={resetMinimumModule}
                className="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Limpar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {MODULE_OPTIONS.map((mod) => {
              const isSelected = selectedModules.includes(mod.id);
              const Icon = mod.icon;
              return (
                <button
                  key={mod.id}
                  type="button"
                  role="checkbox"
                  aria-checked={isSelected}
                  onClick={() => toggleModule(mod.id)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all cursor-pointer ${
                    isSelected
                      ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--text-primary)]"
                      : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isSelected
                          ? "text-[var(--accent-lime-text)]"
                          : "text-[var(--text-secondary)]"
                      }`}
                    />
                    <span className="truncate font-display font-semibold">
                      {mod.label}
                    </span>
                  </span>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition-colors ${
                      isSelected
                        ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                        : "border-[var(--border-strong)] bg-transparent"
                    }`}
                  >
                    {isSelected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Role Segmented Control */}
        <div className="space-y-2">
          <span className="block text-xs font-display font-semibold text-[var(--text-primary)]">
            Permissão
          </span>
          <div
            role="radiogroup"
            aria-label="Nível de permissão"
            className="grid grid-cols-2 gap-1.5 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-1"
          >
            <button
              type="button"
              role="radio"
              aria-checked={role === "viewer"}
              onClick={() => setRole("viewer")}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-display font-semibold transition-all cursor-pointer ${
                role === "viewer"
                  ? "bg-black/[0.06] dark:bg-white/[0.08] text-[var(--text-primary)] border border-black/[0.10] dark:border-white/[0.12]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Pode visualizar (Leitura)</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={role === "editor"}
              onClick={() => setRole("editor")}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-display font-semibold transition-all cursor-pointer ${
                role === "editor"
                  ? "bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)] border border-[var(--accent-lime-border)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent"
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Pode editar (Edição)</span>
            </button>
          </div>
        </div>

        {/* Step 3: Email Invite + Copy Link */}
        <div className="space-y-2.5">
          <form onSubmit={handleEmailInvite} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-secondary)]" />
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrorMessage(null);
                }}
                placeholder="Convidar por e-mail (ex.: nome@dominio.com)"
                aria-label="E-mail da pessoa convidada"
                className="cl-input w-full h-10 rounded-xl pl-9 pr-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={isSendingEmail || selectedModules.length === 0}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-5 text-xs font-display font-bold text-[#09090B] shadow-none disabled:opacity-55 transition-colors cursor-pointer"
            >
              {isSendingEmail ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" />
              )}
              <span>Convidar</span>
            </button>
          </form>

          <button
            type="button"
            onClick={handleCopyInviteLink}
            disabled={isCreatingLink || selectedModules.length === 0}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 text-xs font-display font-semibold text-[var(--text-primary)] disabled:opacity-55 transition-colors cursor-pointer"
          >
            {isCreatingLink ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : linkCopiedBanner ? (
              <Check className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
            ) : (
              <Link2 className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
            )}
            <span>
              {linkCopiedBanner ? "Link copiado!" : "Copiar link de convite"}
            </span>
          </button>

          {createdInviteUrl && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-3 py-2 text-xs">
              <div className="min-w-0">
                <p className="font-display font-semibold text-[var(--text-primary)]">
                  {linkCopiedBanner || "Convite pronto para compartilhar"}
                </p>
                <p className="truncate text-[11px] text-[var(--text-secondary)]">
                  {createdInviteUrl}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyText(createdInviteUrl);
                  if (ok) {
                    setLinkCopiedBanner("Link copiado!");
                    window.setTimeout(() => setLinkCopiedBanner(null), 2500);
                  }
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3 py-1.5 text-[11px] font-display font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Copy className="h-3 w-3" />
                <span>Copiar</span>
              </button>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs text-red-600 dark:text-red-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Step 4: Active Collaborators & Pending Invites */}
        <div className="border-t border-[var(--border-glass)] pt-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-display font-semibold text-[var(--text-primary)]">
              <Users className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <span>Pessoas com acesso ({myShares.length})</span>
            </h3>
          </div>

          {myShares.length === 0 ? (
            <div className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] px-4 py-5 text-center">
              <p className="text-xs text-[var(--text-secondary)]">
                Seu espaço ainda é totalmente privado. Gere um link ou convide
                alguém por e-mail quando quiser colaborar.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
              {myShares.map((share) => {
                const displayLabel =
                  share.memberName ||
                  share.memberEmail ||
                  "Convite por link";
                const secondaryLabel =
                  share.memberName && share.memberEmail
                    ? share.memberEmail
                    : share.status === "pending"
                      ? "Aguardando aceite"
                      : "Colaborador ativo";
                const isBusy = busyShareId === share.id;

                return (
                  <div
                    key={share.id}
                    className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] font-display text-[11px] font-bold text-[var(--text-primary)]">
                          {getInitials(displayLabel)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-display font-semibold text-[var(--text-primary)]">
                              {displayLabel}
                            </p>
                            <span
                              className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-display font-semibold ${
                                share.status === "accepted"
                                  ? "border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                                  : "border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]"
                              }`}
                            >
                              {share.status === "accepted"
                                ? "Ativo"
                                : "Pendente"}
                            </span>
                          </div>
                          <p className="truncate text-[11px] text-[var(--text-secondary)]">
                            {secondaryLabel}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="w-[104px]">
                          <GlassSelect
                            size="sm"
                            ariaLabel={`Permissão de ${displayLabel}`}
                            value={share.role}
                            disabled={isBusy}
                            options={ROLE_SELECT_OPTIONS}
                            onChange={(nextVal) => {
                              if (nextVal === "viewer" || nextVal === "editor") {
                                void handleChangeShareRole(share, nextVal);
                              }
                            }}
                          />
                        </div>

                        {share.status === "pending" && share.inviteToken && (
                          <button
                            type="button"
                            onClick={() => void handleCopyExistingInvite(share)}
                            title="Copiar link do convite"
                            aria-label="Copiar link do convite"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                          >
                            {copiedShareId === share.id ? (
                              <Check className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleRevokeShare(share.id)}
                          disabled={isBusy}
                          title="Revogar acesso"
                          aria-label={`Revogar acesso de ${displayLabel}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)] hover:border-red-500/35 hover:bg-red-500/10 hover:text-red-500 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {share.allowedModules.map((mod) => (
                        <span
                          key={mod}
                          className="inline-flex items-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]"
                        >
                          {SHAREABLE_MODULE_LABELS[mod]}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </GlassModal>
  );
}
