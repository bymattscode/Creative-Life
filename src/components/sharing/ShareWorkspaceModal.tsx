"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  Check,
  Copy,
  Crown,
  ExternalLink,
  FolderPlus,
  Layers,
  Link2,
  Loader2,
  Mail,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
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
  TEAM_ROLE_DESCRIPTIONS,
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

  // Create team form state
  const [newTeamName, setNewTeamName] = useState("");
  const [dataSource, setDataSource] = useState<TeamDataSource>("blank");
  const [newTeamModules, setNewTeamModules] = useState<ShareableModuleId[]>([
    "week",
    "content",
  ]);
  const [isCreatingTeam, setIsCreatingTeam] = useState(false);

  // Invite form state (Manage mode)
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] =
    useState<Exclude<TeamRole, "owner">>("editor");
  const [inviteModules, setInviteModules] = useState<ShareableModuleId[]>(() =>
    activeTeam && activeTeam.myAllowedModules.length > 0
      ? [...activeTeam.myAllowedModules]
      : ["week"]
  );
  const [isInvitingEmail, setIsInvitingEmail] = useState(false);
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);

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
    const cleanName = newTeamName.trim();
    if (!cleanName) {
      setFeedback({
        type: "error",
        text: "Informe um nome para o quadro de equipe.",
      });
      return;
    }
    if (newTeamModules.length === 0) {
      setFeedback({
        type: "error",
        text: "Selecione pelo menos uma área para o quadro.",
      });
      return;
    }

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
      text: `Quadro "${res.team.name}" criado! Agora você já pode convidar participantes.`,
    });
  };

  const handleInviteByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managedTeam) return;
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setFeedback({
        type: "error",
        text: "Informe um endereço de e-mail válido.",
      });
      return;
    }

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
        ? "Link de convite gerado e copiado!"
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
    setFeedback({ type: "success", text: "Cargo atualizado com sucesso." });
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
          // Close ShareWorkspaceModal cleanly so EmptyTeamDecisionModal appears alone on top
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
                ? `Quadro "${confirmIntent.teamName}" arquivado em Quadros salvos.`
                : `Quadro "${confirmIntent.teamName}" reativado com sucesso.`,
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
  const effectiveMode: ModalMode =
    mode === "manage" && managedTeam ? "manage" : "create";

  const handleParentModalClose = () => {
    if (isConfirmBusy) return;
    if (confirmIntent) {
      setConfirmIntent(null);
      return;
    }
    onClose();
  };

  return (
    <>
      <GlassModal
        open
        onClose={handleParentModalClose}
        title={
          effectiveMode === "manage" && managedTeam
            ? `Quadro: ${managedTeam.name}`
            : "Quadros de equipe"
        }
        description={
          effectiveMode === "manage" && managedTeam
            ? "Gerencie participantes, cargos e convites deste quadro isolado."
            : "Crie um quadro independente para colaborar sem expor seu Meu Espaço."
        }
        maxWidthClass="max-w-xl"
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
            <div className="rounded-2xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] p-3.5 space-y-2">
              <p className="font-display text-xs font-bold text-[var(--text-primary)]">
                Você tem {pendingTeamInvites.length}{" "}
                {pendingTeamInvites.length === 1
                  ? "convite pendente"
                  : "convites pendentes"}
              </p>
              <div className="space-y-1.5">
                {pendingTeamInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] px-3 py-2"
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
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-3 py-1 font-display text-[11px] font-bold text-[#09090B] shadow-none transition-colors"
                    >
                      <span>Abrir</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick switcher across managed teams + Create button */}
          {manageableTeams.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {manageableTeams.map((team) => {
                const isSelected =
                  mode === "manage" && managedTeam?.id === team.id;
                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => {
                      setMode("manage");
                      setSelectedTeamId(team.id);
                      setInviteModules([...team.myAllowedModules]);
                      setFeedback(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-display text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--text-primary)]"
                        : "bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.08] dark:border-white/[0.08] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {team.status === "archived" ? (
                      <Archive className="h-3 w-3 shrink-0" />
                    ) : (
                      <Users className="h-3 w-3 shrink-0 text-[var(--accent-lime-text)]" />
                    )}
                    <span className="max-w-[140px] truncate">{team.name}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setMode("create");
                  setFeedback(null);
                }}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 font-display text-xs font-semibold transition-colors cursor-pointer ${
                  mode === "create"
                    ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B] shadow-none"
                    : "bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border-black/[0.08] dark:border-white/[0.10] text-[var(--text-primary)]"
                }`}
              >
                <Plus className="h-3 w-3" />
                <span>Novo quadro</span>
              </button>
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

          {/* MODE 1: CREATE NEW ISOLATED TEAM BOARD */}
          {effectiveMode === "create" && (
            <form onSubmit={handleCreateTeam} className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-3.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                <Shield className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent-lime-text)]" />
                <p>
                  Seu{" "}
                  <strong className="text-[var(--text-primary)]">
                    Meu Espaço
                  </strong>{" "}
                  permanece 100% individual e privado. Cada quadro de equipe é
                  independente.
                </p>
              </div>

              <div>
                <label
                  htmlFor="team-board-name"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Nome do quadro
                </label>
                <input
                  id="team-board-name"
                  type="text"
                  required
                  maxLength={80}
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder="Ex.: Equipe Dev, Projeto Petrobras, Estúdio..."
                  className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Origem dos dados
                </span>
                <div
                  role="radiogroup"
                  aria-label="Origem dos dados do quadro"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={dataSource === "blank"}
                    onClick={() => setDataSource("blank")}
                    className={`rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                      dataSource === "blank"
                        ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)]"
                        : "bg-black/[0.025] dark:bg-white/[0.03] border-black/[0.08] dark:border-white/[0.08] hover:bg-black/[0.05] dark:hover:bg-white/[0.06]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold text-[var(--text-primary)]">
                        <Sparkles className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
                        <span>Iniciar quadro do zero</span>
                      </span>
                      {dataSource === "blank" && (
                        <Check className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
                      )}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      Quadro limpo, sem tarefas ou itens antigos.
                    </p>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={dataSource === "copy_personal"}
                    onClick={() => setDataSource("copy_personal")}
                    className={`rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                      dataSource === "copy_personal"
                        ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)]"
                        : "bg-black/[0.025] dark:bg-white/[0.03] border-black/[0.08] dark:border-white/[0.08] hover:bg-black/[0.05] dark:hover:bg-white/[0.06]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold text-[var(--text-primary)]">
                        <Layers className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
                        <span>Copiar do meu espaço</span>
                      </span>
                      {dataSource === "copy_personal" && (
                        <Check className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
                      )}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      Cria um clone independente das áreas selecionadas. Edições
                      nunca alteram seu espaço individual.
                    </p>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Áreas do quadro
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {newTeamModules.length}{" "}
                    {newTeamModules.length === 1
                      ? "selecionada"
                      : "selecionadas"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SHAREABLE_MODULES.map((mod) => {
                    const active = newTeamModules.includes(mod);
                    return (
                      <button
                        key={mod}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleCreateModule(mod)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-display text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--text-primary)]"
                            : "bg-black/[0.025] dark:bg-white/[0.03] border-black/[0.08] dark:border-white/[0.08] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {active && (
                          <Check className="h-3 w-3 text-[var(--accent-lime-text)]" />
                        )}
                        <span>{SHAREABLE_MODULE_LABELS[mod]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={
                    isCreatingTeam ||
                    teamsMigrationRequired ||
                    !newTeamName.trim()
                  }
                  className="inline-flex items-center gap-2 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-5 py-2.5 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isCreatingTeam ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FolderPlus className="h-3.5 w-3.5" />
                  )}
                  <span>Criar quadro de equipe</span>
                </button>
              </div>
            </form>
          )}

          {/* MODE 2: MANAGE TEAM BOARD & ROLE HIERARCHY */}
          {effectiveMode === "manage" && managedTeam && (
            <div className="space-y-5">
              {/* Board Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] px-3.5 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate font-display text-sm font-bold text-[var(--text-primary)]">
                    {managedTeam.name}
                  </span>
                  <span className="rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-2 py-0.5 font-display text-[10px] font-bold text-[var(--accent-lime-text)]">
                    {TEAM_ROLE_LABELS[managedTeam.myRole]}
                  </span>
                  {isManagedTeamArchived && (
                    <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-display text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      Salvo
                    </span>
                  )}
                </div>

                {activeTeam?.id !== managedTeam.id && (
                  <button
                    type="button"
                    onClick={() => {
                      switchTeam(managedTeam.id);
                      onClose();
                    }}
                    className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3 py-1 font-display text-[11px] font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    Abrir quadro
                  </button>
                )}
              </div>

              {/* Invite Form (disabled while archived) */}
              {!isManagedTeamArchived && (
                <div className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-4 space-y-3.5">
                  <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    Convidar para o quadro
                  </h3>

                  {/* Role selector respecting hierarchy */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
                      Cargo do convidado
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {assignableRoles.map((role) => {
                        const active = resolvedInviteRole === role;
                        return (
                          <button
                            key={role}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setInviteRole(role)}
                            className={`rounded-full border px-3 py-1 font-display text-xs font-semibold transition-colors cursor-pointer ${
                              active
                                ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B] shadow-none"
                                : "bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.08] dark:border-white/[0.10] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {TEAM_ROLE_LABELS[role]}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {TEAM_ROLE_DESCRIPTIONS[resolvedInviteRole]}
                    </p>
                  </div>

                  {/* Modules selector */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
                      Áreas liberadas
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {availableInviteModules.map((mod) => {
                        const active = resolvedInviteModules.includes(mod);
                        return (
                          <button
                            key={mod}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleInviteModule(mod)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-display text-[11px] font-semibold transition-colors cursor-pointer ${
                              active
                                ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--text-primary)]"
                                : "bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.08] dark:border-white/[0.08] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {active && (
                              <Check className="h-3 w-3 text-[var(--accent-lime-text)]" />
                            )}
                            <span>{SHAREABLE_MODULE_LABELS[mod]}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Email invite + Copy link */}
                  <form
                    onSubmit={handleInviteByEmail}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <div className="relative flex-1">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      <input
                        type="email"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="email@exemplo.com"
                        aria-label="E-mail do convidado"
                        className="cl-input w-full rounded-full pl-9 pr-3.5 py-2 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isInvitingEmail || !inviteEmail.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-4 py-2 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isInvitingEmail ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>Convidar</span>
                    </button>
                  </form>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/[0.06] dark:border-white/[0.06]">
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Ou compartilhe um link único de acesso
                    </span>
                    <button
                      type="button"
                      disabled={isGeneratingLink}
                      onClick={() => void handleGenerateInviteLink()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3.5 py-1.5 font-display text-[11px] font-semibold text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isGeneratingLink ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : copiedId === "link-invite" ? (
                        <Check className="h-3 w-3 text-[var(--accent-lime-text)]" />
                      ) : (
                        <Link2 className="h-3 w-3" />
                      )}
                      <span>
                        {copiedId === "link-invite"
                          ? "Link copiado!"
                          : "Copiar link de convite"}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Members List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    Pessoas neste quadro
                  </h3>
                  <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {managedTeam.members.length}{" "}
                    {managedTeam.members.length === 1 ? "pessoa" : "pessoas"}
                  </span>
                </div>

                <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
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

                    return (
                      <div
                        key={member.id}
                        className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar
                              name={displayName}
                              avatarUrl={member.avatarUrl}
                              size="md"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate font-display text-xs font-bold text-[var(--text-primary)]">
                                  {displayName}
                                  {isSelf ? " (Você)" : ""}
                                </p>
                                <span
                                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-display font-bold ${
                                    member.status === "accepted"
                                      ? "bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                  }`}
                                >
                                  {member.status === "accepted"
                                    ? "Ativo"
                                    : "Pendente"}
                                </span>
                              </div>
                              {member.email && member.name && (
                                <p className="truncate text-[11px] text-[var(--text-secondary)]">
                                  {member.email}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {member.status === "pending" && (
                              <button
                                type="button"
                                onClick={() => {
                                  const url = `${window.location.origin}/convite/${member.inviteToken}`;
                                  void copyToClipboard(url, member.id);
                                }}
                                title="Copiar link do convite"
                                aria-label="Copiar link do convite"
                                className="flex h-7 w-7 items-center justify-center rounded-full border border-black/[0.08] dark:border-white/[0.10] bg-black/[0.03] dark:bg-white/[0.04] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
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
                                  value={member.role}
                                  disabled={isBusy}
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
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-black/[0.05] dark:border-white/[0.05]">
                          <div className="flex flex-wrap gap-1">
                            {member.allowedModules.map((mod) => (
                              <span
                                key={mod}
                                className="rounded-full border border-black/[0.06] dark:border-white/[0.08] bg-black/[0.025] dark:bg-white/[0.03] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]"
                              >
                                {SHAREABLE_MODULE_LABELS[mod]}
                              </span>
                            ))}
                          </div>

                          <div className="flex items-center gap-1.5">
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
                                className="inline-flex items-center gap-1 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-2.5 py-1 font-display text-[10px] font-semibold text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Crown className="h-3 w-3 text-[var(--accent-lime-text)]" />
                                <span>Transferir</span>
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
                                className="inline-flex items-center gap-1 rounded-full border border-red-500/25 bg-red-500/10 hover:bg-red-500/15 px-2.5 py-1 font-display text-[10px] font-semibold text-red-600 dark:text-red-400 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Remover</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Owner Board Management (Archive / Reactivate / Delete) */}
              {canArchiveOrDeleteTeam(managedTeam.myRole) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-black/[0.08] dark:border-white/[0.08]">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    Gestão do quadro
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmIntent({
                          kind: "archive_team",
                          teamId: managedTeam.id,
                          teamName: managedTeam.name,
                          nextStatus: isManagedTeamArchived
                            ? "active"
                            : "archived",
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3 py-1.5 font-display text-[11px] font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      {isManagedTeamArchived ? (
                        <>
                          <RotateCcw className="h-3 w-3 text-[var(--accent-lime-text)]" />
                          <span>Reativar quadro</span>
                        </>
                      ) : (
                        <>
                          <Archive className="h-3 w-3" />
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
                      className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 hover:bg-red-500/15 px-3 py-1.5 font-display text-[11px] font-semibold text-red-600 dark:text-red-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Deletar quadro</span>
                    </button>
                  </div>
                </div>
              )}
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
                  ? `Arquivar o quadro "${confirmIntent.teamName}" em Quadros salvos? Os dados ficam preservados para consulta ou reativação futura.`
                  : `Reativar o quadro "${confirmIntent.teamName}" para edição colaborativa?`)}
              {confirmIntent.kind === "delete_team" &&
                `Deletar permanentemente o quadro "${confirmIntent.teamName}"? Seu Meu Espaço não será afetado.`}
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isConfirmBusy}
                onClick={() => setConfirmIntent(null)}
                className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 font-display text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>

              <button
                type="button"
                disabled={isConfirmBusy}
                onClick={() => void handleExecuteConfirm()}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-display text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 shadow-none ${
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
