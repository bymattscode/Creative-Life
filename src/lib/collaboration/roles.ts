export type TeamRole = "owner" | "admin" | "editor" | "member";

export const TEAM_ROLE_RANK: Record<TeamRole, number> = {
  owner: 4,
  admin: 3,
  editor: 2,
  member: 1,
};

export const TEAM_ROLE_LABELS: Record<TeamRole, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  editor: "Editor",
  member: "Membro",
};

export const TEAM_ROLE_DESCRIPTIONS: Record<TeamRole, string> = {
  owner:
    "Controle total do quadro, membros, cargos, transferência de propriedade e arquivamento.",
  admin:
    "Edita conteúdo, convida pessoas e gerencia editores e membros.",
  editor:
    "Cria, edita, conclui itens, define responsáveis e comenta nas áreas liberadas.",
  member: "Visualiza os dados das áreas liberadas em modo somente leitura.",
};

export const ASSIGNABLE_TEAM_ROLES: TeamRole[] = ["admin", "editor", "member"];

export function isValidTeamRole(value: unknown): value is TeamRole {
  return (
    value === "owner" ||
    value === "admin" ||
    value === "editor" ||
    value === "member"
  );
}

/**
 * Owner, Admin, and Editor can edit content inside allowed modules.
 * Member is strictly read-only.
 */
export function canEditTeamContent(role: TeamRole | null | undefined): boolean {
  return role === "owner" || role === "admin" || role === "editor";
}

/**
 * Only Owner and Admin can invite new members or generate invite links.
 */
export function canInviteTeamMembers(
  role: TeamRole | null | undefined
): boolean {
  return role === "owner" || role === "admin";
}

/**
 * Owner can assign admin | editor | member.
 * Admin can assign only editor | member.
 * Editor and Member cannot assign roles.
 */
export function canAssignRole(
  actorRole: TeamRole | null | undefined,
  nextRole: TeamRole | null | undefined
): boolean {
  if (!actorRole || !nextRole) return false;
  if (nextRole === "owner") return false;
  if (actorRole === "owner") {
    return nextRole === "admin" || nextRole === "editor" || nextRole === "member";
  }
  if (actorRole === "admin") {
    return nextRole === "editor" || nextRole === "member";
  }
  return false;
}

/**
 * Owner can manage admin | editor | member.
 * Admin can manage only editor | member (never owner or another admin).
 */
export function canManageMember(
  actorRole: TeamRole | null | undefined,
  targetRole: TeamRole | null | undefined
): boolean {
  if (!actorRole || !targetRole) return false;
  if (targetRole === "owner") return false;
  if (actorRole === "owner") {
    return (
      targetRole === "admin" ||
      targetRole === "editor" ||
      targetRole === "member"
    );
  }
  if (actorRole === "admin") {
    return targetRole === "editor" || targetRole === "member";
  }
  return false;
}

export function canTransferOwnership(
  actorRole: TeamRole | null | undefined
): boolean {
  return actorRole === "owner";
}

export function canArchiveOrDeleteTeam(
  actorRole: TeamRole | null | undefined
): boolean {
  return actorRole === "owner";
}
