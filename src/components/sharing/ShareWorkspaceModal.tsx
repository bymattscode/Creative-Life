"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Clapperboard,
  Copy,
  Crown,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  Mail,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { GlassModal } from "@/components/ui/GlassModal";
import { GlassSelect } from "@/components/ui/GlassSelect";
import { UserAvatar } from "@/components/ui/UserAvatar";
import {
  ASSIGNABLE_TEAM_ROLES,
  canArchiveOrDeleteTeam,
  canAssignRole,
  canInviteTeamMembers,
  canManageMember,
  canTransferOwnership,
  TEAM_ROLE_LABELS,
  type TeamRole,
} from "@/lib/collaboration/roles";
import {
  SHAREABLE_MODULE_LABELS,
  SHAREABLE_MODULES,
  type ShareableModuleId,
  type TeamDataSource,
  type TeamMemberItem,
  type TeamWorkspaceSummary,
} from "@/lib/collaboration/types";

type ModalMode = "create" | "manage";

const AREA_ICONS: Record<
  ShareableModuleId,
  React.ComponentType<{ className?: string }>
> = {
  week: CalendarDays,
  content: Clapperboard,
  goals: Target,
  notes: FileText,
  habits: CheckCircle2,
  reading: BookOpen,
};

type ConfirmIntent =
  | {
      kind: "remove_member";
      teamId: string;
      teamName: string;
      member: TeamMemberItem;
    }
  | {
      kind: "transfer_ownership";
      teamId: string;
      teamName: string;
      targetUserId: string;
      targetName: string;
    }
  | {
      kind: "archive_team";
      teamId: string;
      teamName: string;
      nextStatus: "archived" | "active";
    }
  | {
      kind: "delete_team";
      teamId: string;
      teamName: string;
    };

export function ShareWorkspaceModal() {
  const { isSandbox, isShareModalOpen, setIsShareModalOpen, activeTeam } =
    useCreativeLife();
  const [preferredMode, setPreferredMode] = useState<ModalMode | null>(null);

  // Allow TopNav's "+ Novo quadro de equipe" trigger to force creation mode cleanly
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleOpenCreate = () => {
      setPreferredMode("create");
      setIsShareModalOpen(true);
    };
    window.addEventListener("cl:open-create-team", handleOpenCreate);
    return () => {
      window.removeEventListener("cl:open-create-team", handleOpenCreate);
    };
  }, [setIsShareModalOpen]);

  if (isSandbox || !isShareModalOpen) {
    return null;
  }

  const resolvedInitialMode: ModalMode =
    preferredMode ??
    (activeTeam && canInviteTeamMembers(activeTeam.myRole)
      ? "manage"
      : "create");

  return (
    <ShareWorkspaceModalBody
      initialMode={resolvedInitialMode}
      onClose={() => {
        setPreferredMode(null);
        setIsShareModalOpen(false);
      }}
    />
  );
}

function ShareWorkspaceModalBody({
  initialMode,
  onClose,
}: {
  initialMode: ModalMode;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const {
    activeTeams,
    archivedTeams,
    pendingTeamInvites,
    teamsMigrationRequired,
    activeTeam,
    switchTeam,
    createTeamBoard,
    updateTeamBoard,
    deleteTeamBoard,
    inviteTeamMember,
    updateTeamMember,
    removeTeamMember,
    transferTeamOwnership,
  } = useCreativeLife();

  const currentUserId = user?.id ?? null;

  const manageableTeams = useMemo(() => {
    return [...activeTeams, ...archivedTeams].filter((t) =>
      canInviteTeamMembers(t.myRole)
    );
  }, [activeTeams, archivedTeams]);

  const [mode, setMode] = useState<ModalMode>(initialMode);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(() =>
    activeTeam && canInviteTeamMembers(activeTeam.myRole)
      ? activeTeam.id
      : (manageableTeams[0]?.id ?? null)
  );

  // Create team form state (Tela A)
  const [newTeamName, setNewTeamName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState<TeamDataSource>("blank");
  const [newTeamModules, setNewTeamModules] = useState<ShareableModuleId[]>([
    "week",
    "content",
  ]);
  const [isCreatingTeam, setIsCreatingTeam] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Invite form state (Tela B)
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteEmailError, setInviteEmailError] = useState<string | null>(null);
  const [inviteRole, setInviteRole] =
    useState<Exclude<TeamRole, "owner">>("editor");
  const [inviteModules, setInviteModules] = useState<ShareableModuleId[]>(() =>
    activeTeam && activeTeam.myAllowedModules.length > 0
      ? [...activeTeam.myAllowedModules]
      : ["week"]
  );
  const [isInvitingEmail, setIsInvitingEmail] = useState(false);
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);
  const emailInputRef = useRef<HTMLInputElement>(null);

  // Member actions & confirmations
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [confirmIntent, setConfirmIntent] = useState<ConfirmIntent | null>(
    null
  );
  const [isConfirmBusy, setIsConfirmBusy] = useState(false);

  const managedTeam: TeamWorkspaceSummary | null = useMemo(() => {
    if (mode !== "manage") return null;
    if (selectedTeamId) {
      const found = manageableTeams.find((t) => t.id === selectedTeamId);
      if (found) return found;
    }
    if (activeTeam && canInviteTeamMembers(activeTeam.myRole)) {
      return activeTeam;
    }
    return manageableTeams[0] ?? null;
  }, [mode, selectedTeamId, manageableTeams, activeTeam]);

  const effectiveMode: ModalMode =
    mode === "manage" && managedTeam ? "manage" : "create";

  const availableInviteModules = useMemo<ShareableModuleId[]>(() => {
    if (!managedTeam) return [];
    return managedTeam.myRole === "owner"
      ? managedTeam.allowedModules
      : managedTeam.myAllowedModules;
  }, [managedTeam]);

  const resolvedInviteModules = useMemo<ShareableModuleId[]>(() => {
    const availSet = new Set(availableInviteModules);
    const filtered = inviteModules.filter((m) => availSet.has(m));
    return filtered.length > 0 ? filtered : availableInviteModules;
  }, [availableInviteModules, inviteModules]);

  const assignableRoles = useMemo<Exclude<TeamRole, "owner">[]>(() => {
    if (!managedTeam) return [];
    return ASSIGNABLE_TEAM_ROLES.filter((role) =>
      canAssignRole(managedTeam.myRole, role)
    ) as Exclude<TeamRole, "owner">[];
  }, [managedTeam]);

  const resolvedInviteRole: Exclude<TeamRole, "owner"> =
    assignableRoles.includes(inviteRole)
      ? inviteRole
      : (assignableRoles[0] ?? "editor");

  const copyToClipboard = async (text: string, marker: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(marker);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === marker ? null : prev));
      }, 2200);
      return true;
    } catch {
      return false;
    }
  };

  const toggleCreateModule = (mod: ShareableModuleId) => {
    setNewTeamModules((prev) => {
      if (prev.includes(mod)) {
        if (prev.length <= 1) return prev;
        return prev.filter((m) => m !== mod);
      }
      return [...prev, mod];
    });
  };

  const toggleInviteModule = (mod: ShareableModuleId) => {
    setInviteModules((prev) => {
      const base = prev.filter((m) => availableInviteModules.includes(m));
      const effective = base.length > 0 ? base : availableInviteModules;
      if (effective.includes(mod)) {
        if (effective.length <= 1) return effective;
        return effective.filter((m) => m !== mod);
      }
      return [...effective, mod];
    });
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingTeam) return;
    if (teamsMigrationRequired) {
      setFeedback({
        type: "error",
        text: "Aplique a migration 0007 no Supabase antes de criar quadros de equipe.",
      });
      return;
    }

    const cleanName = newTeamName.trim();
    if (!cleanName) {
      setNameError("Informe um nome para o quadro de equipe.");
      nameInputRef.current?.focus();
      return;
    }
    if (newTeamModules.length === 0) {
      setFeedback({
        type: "error",
        text: "Selecione pelo menos uma área para o quadro.",
      });
      return;
    }

    setNameError(null);
    setIsCreatingTeam(true);
    setFeedback(null);
    const res = await createTeamBoard({
      name: cleanName,
      dataSource,
      allowedModules: newTeamModules,
    });
    setIsCreatingTeam(false);

    if (!res.ok || !res.team) {
      setFeedback({
        type: "error",
        text: res.error || "Não foi possível criar o quadro agora.",
      });
      return;
    }

    setNewTeamName("");
    setSelectedTeamId(res.team.id);
    setInviteModules([...res.team.allowedModules]);
    setMode("manage");
    setFeedback({
      type: "success",
      text: `Quadro "${res.team.name}" criado. Convide os participantes abaixo.`,
    });
  };

  const handleInviteByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managedTeam || isInvitingEmail) return;
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setInviteEmailError("Informe um endereço de e-mail válido.");
      emailInputRef.current?.focus();
      return;
    }

    setInviteEmailError(null);
    setIsInvitingEmail(true);
    setFeedback(null);
    const res = await inviteTeamMember(managedTeam.id, {
      mode: "email",
      invitedEmail: cleanEmail,
      role: resolvedInviteRole,
      allowedModules: resolvedInviteModules,
    });
    setIsInvitingEmail(false);

    if (!res.ok) {
      setFeedback({
        type: "error",
        text: res.error || "Não foi possível criar o convite.",
      });
      return;
    }

    setInviteEmail("");
    if (res.inviteUrl) {
      const fullUrl = res.inviteUrl.startsWith("http")
        ? res.inviteUrl
        : `${window.location.origin}${res.inviteUrl}`;
      const copied = await copyToClipboard(fullUrl, "email-invite");
      setFeedback({
        type: "success",
        text: copied
          ? "Convite salvo e link copiado para a área de transferência."
          : "Convite salvo com sucesso.",
      });
    } else {
      setFeedback({ type: "success", text: "Convite salvo com sucesso." });
    }
  };

  const handleGenerateInviteLink = async () => {
    if (!managedTeam) return;
    setIsGeneratingLink(true);
    setFeedback(null);
    const res = await inviteTeamMember(managedTeam.id, {
      mode: "link",
      role: resolvedInviteRole,
      allowedModules: resolvedInviteModules,
    });
    setIsGeneratingLink(false);

    if (!res.ok || !res.inviteUrl) {
      setFeedback({
        type: "error",
        text: res.error || "Não foi possível gerar o link de convite.",
      });
      return;
    }

    const fullUrl = res.inviteUrl.startsWith("http")
      ? res.inviteUrl
      : `${window.location.origin}${res.inviteUrl}`;
    const copied = await copyToClipboard(fullUrl, "link-invite");
    setFeedback({
      type: "success",
      text: copied
        ? "Link de convite gerado e copiado."
        : "Link de convite gerado com sucesso.",
    });
  };

  const handleChangeMemberRole = async (
    teamId: string,
    memberId: string,
    nextRole: Exclude<TeamRole, "owner">
  ) => {
    setBusyMemberId(memberId);
    setFeedback(null);
    const res = await updateTeamMember(teamId, memberId, { role: nextRole });
    setBusyMemberId(null);
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: res.error || "Não foi possível alterar o cargo.",
      });
      return;
    }
    setFeedback({ type: "success", text: "Cargo atualizado." });
  };

  const handleExecuteConfirm = async () => {
    if (!confirmIntent || isConfirmBusy) return;
    setIsConfirmBusy(true);
    setFeedback(null);

    try {
      if (confirmIntent.kind === "remove_member") {
        const res = await removeTeamMember(
          confirmIntent.teamId,
          confirmIntent.member.id
        );
        if (!res.ok) {
          setFeedback({
            type: "error",
            text: res.error || "Não foi possível remover o participante.",
          });
        } else if (res.isEmptyNow) {
          onClose();
        } else {
          setFeedback({
            type: "success",
            text: "Acesso revogado imediatamente.",
          });
        }
      } else if (confirmIntent.kind === "transfer_ownership") {
        const res = await transferTeamOwnership(
          confirmIntent.teamId,
          confirmIntent.targetUserId
        );
        if (!res.ok) {
          setFeedback({
            type: "error",
            text: res.error || "Não foi possível transferir a propriedade.",
          });
        } else {
          setFeedback({
            type: "success",
            text: `Propriedade transferida para ${confirmIntent.targetName}. Agora você é Administrador.`,
          });
        }
      } else if (confirmIntent.kind === "archive_team") {
        const res = await updateTeamBoard(confirmIntent.teamId, {
          status: confirmIntent.nextStatus,
        });
        if (!res.ok) {
          setFeedback({
            type: "error",
            text: res.error || "Não foi possível atualizar o status do quadro.",
          });
        } else {
          setFeedback({
            type: "success",
            text:
              confirmIntent.nextStatus === "archived"
                ? `Quadro "${confirmIntent.teamName}" arquivado em Salvos.`
                : `Quadro "${confirmIntent.teamName}" reativado.`,
          });
        }
      } else if (confirmIntent.kind === "delete_team") {
        const res = await deleteTeamBoard(confirmIntent.teamId);
        if (!res.ok) {
          setFeedback({
            type: "error",
            text: res.error || "Não foi possível deletar o quadro.",
          });
        } else {
          setMode("create");
          setSelectedTeamId(null);
          setFeedback({
            type: "success",
            text: `Quadro "${confirmIntent.teamName}" excluído permanentemente.`,
          });
        }
      }
    } finally {
      setIsConfirmBusy(false);
      setConfirmIntent(null);
    }
  };

  const isManagedTeamArchived = managedTeam?.status === "archived";

  const handleParentModalClose = () => {
    if (isConfirmBusy) return;
    if (confirmIntent) {
      setConfirmIntent(null);
      return;
    }
    onClose();
  };

  const modalTitleBadge =
    effectiveMode === "manage" && managedTeam ? (
      <span className="inline-flex items-center gap-1.5">
        <span className="rounded-full border border-black/[0.10] dark:border-white/[0.12] bg-black/[0.05] dark:bg-white/[0.08] px-2.5 py-0.5 font-display text-[11px] font-semibold text-[var(--text-primary)]">
          {TEAM_ROLE_LABELS[managedTeam.myRole]}
        </span>
        {isManagedTeamArchived && (
          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-display text-[10px] font-semibold text-amber-700 dark:text-amber-300">
            Salvo
          </span>
        )}
      </span>
    ) : undefined;

  const modalFooter =
    effectiveMode === "create" ? (
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={handleParentModalClose}
          className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          form="create-team-board-form"
          disabled={isCreatingTeam}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-5 py-2 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {isCreatingTeam && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>Criar quadro</span>
        </button>
      </div>
    ) : managedTeam && canArchiveOrDeleteTeam(managedTeam.myRole) ? (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() =>
            setConfirmIntent({
              kind: "archive_team",
              teamId: managedTeam.id,
              teamName: managedTeam.name,
              nextStatus: isManagedTeamArchived ? "active" : "archived",
            })
          }
          className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          {isManagedTeamArchived ? (
            <>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reativar quadro</span>
            </>
          ) : (
            <>
              <Archive className="h-3.5 w-3.5" />
              <span>Arquivar quadro</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() =>
            setConfirmIntent({
              kind: "delete_team",
              teamId: managedTeam.id,
              teamName: managedTeam.name,
            })
          }
          className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Deletar quadro</span>
        </button>
      </div>
    ) : undefined;

  return (
    <>
      <GlassModal
        open
        onClose={handleParentModalClose}
        title={
          effectiveMode === "manage" && managedTeam
            ? managedTeam.name
            : "Novo quadro de equipe"
        }
        titleBadge={modalTitleBadge}
        description={
          effectiveMode === "manage" && managedTeam
            ? "Gerencie acessos e convites."
            : "Um espaço separado do seu painel pessoal."
        }
        maxWidthClass={
          effectiveMode === "create" ? "max-w-[500px]" : "max-w-xl"
        }
        footer={modalFooter}
      >
        <div className="space-y-4">
          {teamsMigrationRequired && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                As tabelas de quadros de equipe ainda não foram aplicadas no
                Supabase. Execute{" "}
                <code className="rounded bg-black/10 dark:bg-white/10 px-1 py-0.5 font-mono text-[11px]">
                  supabase/migrations/0007_team_workspaces_and_roles.sql
                </code>{" "}
                no SQL Editor para ativar este recurso.
              </p>
            </div>
          )}

          {/* Pending team invites banner */}
          {pendingTeamInvites.length > 0 && (
            <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.10] bg-black/[0.03] dark:bg-white/[0.04] p-3.5 space-y-2">
              <p className="font-display text-xs font-semibold text-[var(--text-primary)]">
                Você tem {pendingTeamInvites.length}{" "}
                {pendingTeamInvites.length === 1
                  ? "convite pendente"
                  : "convites pendentes"}
              </p>
              <div className="space-y-1.5">
                {pendingTeamInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <UserAvatar
                        name={inv.ownerName}
                        avatarUrl={inv.ownerAvatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-display text-xs font-semibold text-[var(--text-primary)]">
                          {inv.teamName}
                        </p>
                        <p className="truncate text-[11px] text-[var(--text-secondary)]">
                          Convite de {inv.ownerName} ·{" "}
                          {TEAM_ROLE_LABELS[inv.role]}
                        </p>
                      </div>
                    </div>
                    <Link
                      href={`/convite/${inv.inviteToken}`}
                      onClick={onClose}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/[0.08] text-slate-900 border border-black/[0.14] dark:bg-white/[0.12] dark:text-white dark:border-white/[0.15] px-3 py-1 font-display text-[11px] font-semibold transition-colors"
                    >
                      <span>Abrir</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Compact quick switcher across managed teams + New board pill */}
          {manageableTeams.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {manageableTeams.map((team) => {
                const isSelected =
                  effectiveMode === "manage" && managedTeam?.id === team.id;
                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => {
                      setMode("manage");
                      setSelectedTeamId(team.id);
                      setInviteModules([...team.myAllowedModules]);
                      setInviteEmailError(null);
                      setFeedback(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-display text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-black/[0.08] text-slate-900 border-black/[0.14] dark:bg-white/[0.12] dark:text-white dark:border-white/[0.15]"
                        : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {team.status === "archived" ? (
                      <Archive className="h-3 w-3 shrink-0" />
                    ) : (
                      <Users className="h-3 w-3 shrink-0" />
                    )}
                    <span className="max-w-[140px] truncate">{team.name}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setMode("create");
                  setNameError(null);
                  setFeedback(null);
                }}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 font-display text-xs font-semibold transition-colors cursor-pointer ${
                  effectiveMode === "create"
                    ? "bg-black/[0.08] text-slate-900 border-black/[0.14] dark:bg-white/[0.12] dark:text-white dark:border-white/[0.15]"
                    : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Plus className="h-3 w-3" />
                <span>Novo quadro</span>
              </button>

              {effectiveMode === "manage" &&
                managedTeam &&
                activeTeam?.id !== managedTeam.id && (
                  <button
                    type="button"
                    onClick={() => {
                      switchTeam(managedTeam.id);
                      onClose();
                    }}
                    className="ml-auto rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3 py-1.5 font-display text-[11px] font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    Abrir quadro
                  </button>
                )}
            </div>
          )}

          {feedback && (
            <div
              role={feedback.type === "error" ? "alert" : "status"}
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                feedback.type === "error"
                  ? "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
                  : "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--text-primary)]"
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* TELA A: CREATE NEW ISOLATED TEAM BOARD (1:1 parity with Nova meta / Nova tarefa) */}
          {effectiveMode === "create" && (
            <form
              id="create-team-board-form"
              noValidate
              onSubmit={handleCreateTeam}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="team-board-name"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Nome do quadro
                </label>
                <input
                  ref={nameInputRef}
                  id="team-board-name"
                  type="text"
                  maxLength={80}
                  value={newTeamName}
                  onChange={(e) => {
                    setNewTeamName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="Nome da equipe ou projeto"
                  aria-invalid={Boolean(nameError)}
                  className="cl-input w-full h-[42px] rounded-xl px-3.5 py-2.5 text-sm"
                />
                {nameError && (
                  <p
                    role="alert"
                    className="mt-1.5 text-xs text-red-600 dark:text-red-400"
                  >
                    {nameError}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Começar como
                </span>
                <div
                  role="radiogroup"
                  aria-label="Origem dos dados do quadro"
                  className="flex flex-wrap gap-2"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={dataSource === "blank"}
                    onClick={() => setDataSource("blank")}
                    className={`rounded-full border px-3.5 py-1.5 font-display text-xs font-semibold transition-colors cursor-pointer ${
                      dataSource === "blank"
                        ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                        : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Quadro em branco
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={dataSource === "copy_personal"}
                    onClick={() => setDataSource("copy_personal")}
                    className={`rounded-full border px-3.5 py-1.5 font-display text-xs font-semibold transition-colors cursor-pointer ${
                      dataSource === "copy_personal"
                        ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                        : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Copiar do meu espaço
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                  {dataSource === "blank"
                    ? "Inicia vazio, sem tarefas ou registros antigos."
                    : "Cria uma cópia independente das áreas marcadas, sem alterar seu espaço pessoal."}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="block text-xs font-medium text-[var(--text-secondary)]">
                    Áreas do quadro
                  </span>
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {newTeamModules.length}/{SHAREABLE_MODULES.length}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SHAREABLE_MODULES.map((mod) => {
                    const active = newTeamModules.includes(mod);
                    const Icon = AREA_ICONS[mod];
                    return (
                      <button
                        key={mod}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleCreateModule(mod)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-display text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                            : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{SHAREABLE_MODULE_LABELS[mod]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </form>
          )}

          {/* TELA B: MANAGE TEAM BOARD & ROLE HIERARCHY (1:1 parity with Nova meta / Nova tarefa) */}
          {effectiveMode === "manage" && managedTeam && (
            <div className="space-y-5">
              {/* Compact Invite Section */}
              {!isManagedTeamArchived && (
                <div className="space-y-3">
                  <h3 className="block text-xs font-medium text-[var(--text-secondary)]">
                    Convidar
                  </h3>

                  <form
                    noValidate
                    onSubmit={handleInviteByEmail}
                    className="space-y-1.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <div className="relative flex-1">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-secondary)]" />
                        <input
                          ref={emailInputRef}
                          type="email"
                          value={inviteEmail}
                          onChange={(e) => {
                            setInviteEmail(e.target.value);
                            if (inviteEmailError) setInviteEmailError(null);
                          }}
                          placeholder="email@exemplo.com"
                          aria-label="E-mail do convidado"
                          aria-invalid={Boolean(inviteEmailError)}
                          className="cl-input w-full h-[42px] rounded-xl pl-10 pr-3.5 text-sm"
                        />
                      </div>

                      <div className="sm:w-40">
                        <GlassSelect
                          value={resolvedInviteRole}
                          ariaLabel="Cargo do convidado"
                          onChange={(val) =>
                            setInviteRole(val as Exclude<TeamRole, "owner">)
                          }
                          options={assignableRoles.map((role) => ({
                            value: role,
                            label: TEAM_ROLE_LABELS[role],
                          }))}
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isInvitingEmail}
                        className="inline-flex h-[42px] items-center justify-center gap-1.5 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-5 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                      >
                        {isInvitingEmail && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        <span>Convidar</span>
                      </button>
                    </div>

                    {inviteEmailError && (
                      <p
                        role="alert"
                        className="text-xs text-red-600 dark:text-red-400"
                      >
                        {inviteEmailError}
                      </p>
                    )}
                  </form>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      role="group"
                      aria-label="Áreas liberadas para o convite"
                      className="flex flex-wrap gap-1.5"
                    >
                      {availableInviteModules.map((mod) => {
                        const active = resolvedInviteModules.includes(mod);
                        const Icon = AREA_ICONS[mod];
                        return (
                          <button
                            key={mod}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleInviteModule(mod)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-display text-xs font-semibold transition-colors cursor-pointer ${
                              active
                                ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                                : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            <Icon className="h-3 w-3 shrink-0" />
                            <span>{SHAREABLE_MODULE_LABELS[mod]}</span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={isGeneratingLink}
                      onClick={() => void handleGenerateInviteLink()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3.5 py-1.5 font-display text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                    >
                      {isGeneratingLink ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : copiedId === "link-invite" ? (
                        <Check className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {copiedId === "link-invite"
                          ? "Link copiado"
                          : "Copiar link de convite"}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Clean Participants List (dividers, zero nested heavy boxes, zero redundant Ativo badge) */}
              <div className="space-y-2 border-t border-black/[0.06] dark:border-white/[0.06] pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="block text-xs font-medium text-[var(--text-secondary)]">
                    Participantes
                  </h3>
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {managedTeam.members.length}
                  </span>
                </div>

                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] max-h-64 overflow-y-auto pr-0.5">
                  {managedTeam.members.map((member) => {
                    const displayName =
                      member.name ||
                      member.email ||
                      "Convite por link aberto";
                    const isSelf =
                      Boolean(member.userId) && member.userId === currentUserId;
                    const canManageThis =
                      !isSelf &&
                      !isManagedTeamArchived &&
                      canManageMember(managedTeam.myRole, member.role);
                    const canTransferToThis =
                      !isSelf &&
                      !isManagedTeamArchived &&
                      member.status === "accepted" &&
                      Boolean(member.userId) &&
                      canTransferOwnership(managedTeam.myRole);
                    const isBusy = busyMemberId === member.id;
                    const areasSummary = member.allowedModules
                      .map((mod) => SHAREABLE_MODULE_LABELS[mod])
                      .join(" · ");

                    return (
                      <div
                        key={member.id}
                        className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <UserAvatar
                            name={displayName}
                            avatarUrl={member.avatarUrl}
                            size="md"
                            className="mt-0.5"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate font-display text-xs font-bold text-[var(--text-primary)]">
                                {displayName}
                                {isSelf && (
                                  <span className="ml-1 font-normal text-[var(--text-secondary)]">
                                    (você)
                                  </span>
                                )}
                              </p>
                              {member.status === "pending" && (
                                <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-display font-semibold text-amber-700 dark:text-amber-300">
                                  Pendente
                                </span>
                              )}
                            </div>
                            {member.email && member.name && (
                              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                                {member.email}
                              </p>
                            )}
                            {areasSummary && (
                              <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                                {areasSummary}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 pl-11 sm:pl-0">
                          {member.status === "pending" && (
                            <button
                              type="button"
                              onClick={() => {
                                const url = `${window.location.origin}/convite/${member.inviteToken}`;
                                void copyToClipboard(url, member.id);
                              }}
                              title="Copiar link do convite"
                              aria-label="Copiar link do convite"
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] dark:border-white/[0.10] bg-black/[0.03] dark:bg-white/[0.04] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              {copiedId === member.id ? (
                                <Check className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}

                          {canManageThis ? (
                            <div className="w-36">
                              <GlassSelect
                                size="sm"
                                value={member.role}
                                disabled={isBusy}
                                ariaLabel={`Cargo de ${displayName}`}
                                onChange={(nextVal) =>
                                  void handleChangeMemberRole(
                                    managedTeam.id,
                                    member.id,
                                    nextVal as Exclude<TeamRole, "owner">
                                  )
                                }
                                options={assignableRoles.map((r) => ({
                                  value: r,
                                  label: TEAM_ROLE_LABELS[r],
                                }))}
                              />
                            </div>
                          ) : (
                            <span className="rounded-full border border-black/[0.08] dark:border-white/[0.10] bg-black/[0.03] dark:bg-white/[0.04] px-2.5 py-1 font-display text-[11px] font-semibold text-[var(--text-primary)]">
                              {TEAM_ROLE_LABELS[member.role]}
                            </span>
                          )}

                          {canTransferToThis && member.userId && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setConfirmIntent({
                                  kind: "transfer_ownership",
                                  teamId: managedTeam.id,
                                  teamName: managedTeam.name,
                                  targetUserId: member.userId!,
                                  targetName: displayName,
                                })
                              }
                              title={`Transferir propriedade para ${displayName}`}
                              aria-label={`Transferir propriedade para ${displayName}`}
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              <Crown className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {canManageThis && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setConfirmIntent({
                                  kind: "remove_member",
                                  teamId: managedTeam.id,
                                  teamName: managedTeam.name,
                                  member,
                                })
                              }
                              title={`Remover ${displayName}`}
                              aria-label={`Remover ${displayName}`}
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 hover:bg-red-500/15 text-red-600 dark:text-red-400 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </GlassModal>

      {/* Mandatory GlassModal Confirmation Dialog (never window.confirm) */}
      <GlassModal
        open={Boolean(confirmIntent)}
        onClose={() => {
          if (!isConfirmBusy) setConfirmIntent(null);
        }}
        dismissible={!isConfirmBusy}
        title={
          confirmIntent?.kind === "remove_member"
            ? "Remover participante"
            : confirmIntent?.kind === "transfer_ownership"
              ? "Transferir propriedade"
              : confirmIntent?.kind === "archive_team"
                ? confirmIntent.nextStatus === "archived"
                  ? "Arquivar quadro"
                  : "Reativar quadro"
                : "Deletar quadro de equipe"
        }
        maxWidthClass="max-w-md"
      >
        {confirmIntent && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              {confirmIntent.kind === "remove_member" &&
                `Remover ${confirmIntent.member.name || confirmIntent.member.email || "este convite"} do quadro "${confirmIntent.teamName}"? O acesso será encerrado na hora.`}
              {confirmIntent.kind === "transfer_ownership" &&
                `Transferir propriedade de "${confirmIntent.teamName}" para ${confirmIntent.targetName}? Você passará a ser Administrador e ${confirmIntent.targetName} será o novo Proprietário.`}
              {confirmIntent.kind === "archive_team" &&
                (confirmIntent.nextStatus === "archived"
                  ? `Arquivar o quadro "${confirmIntent.teamName}" em Salvos? Os dados ficam preservados para consulta ou reativação futura.`
                  : `Reativar o quadro "${confirmIntent.teamName}" para edição colaborativa?`)}
              {confirmIntent.kind === "delete_team" &&
                `Deletar permanentemente o quadro "${confirmIntent.teamName}"? Seu Meu Espaço não será afetado.`}
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isConfirmBusy}
                onClick={() => setConfirmIntent(null)}
                className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Cancelar
              </button>

              <button
                type="button"
                disabled={isConfirmBusy}
                onClick={() => void handleExecuteConfirm()}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-display text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shadow-none ${
                  confirmIntent.kind === "remove_member" ||
                  confirmIntent.kind === "delete_team"
                    ? "bg-red-600 hover:bg-red-500 text-white"
                    : "bg-[#B8FF00] hover:bg-[#b5f226] text-[#09090B]"
                }`}
              >
                {isConfirmBusy && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>
                  {confirmIntent.kind === "remove_member"
                    ? "Remover agora"
                    : confirmIntent.kind === "transfer_ownership"
                      ? "Transferir propriedade"
                      : confirmIntent.kind === "archive_team"
                        ? confirmIntent.nextStatus === "archived"
                          ? "Arquivar quadro"
                          : "Reativar quadro"
                        : "Deletar permanentemente"}
                </span>
              </button>
            </div>
          </div>
        )}
      </GlassModal>
    </>
  );
}
