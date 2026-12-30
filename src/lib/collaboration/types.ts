export const SHAREABLE_MODULES = [
  "week",
  "content",
  "goals",
  "notes",
  "habits",
  "reading",
] as const;

export type ShareableModuleId = (typeof SHAREABLE_MODULES)[number];

export type ShareRole = "viewer" | "editor";
export type ShareStatus = "pending" | "accepted" | "revoked";

export type ActivityAction =
  | "created"
  | "updated"
  | "completed"
  | "deleted"
  | "moved"
  | "joined"
  | "commented";

export const SHAREABLE_MODULE_LABELS: Record<ShareableModuleId, string> = {
  week: "Agenda",
  content: "Conteúdo",
  goals: "Metas",
  notes: "Notas",
  habits: "Hábitos",
  reading: "Leituras",
};

export const SHARE_ROLE_LABELS: Record<ShareRole, string> = {
  viewer: "Pode visualizar",
  editor: "Pode editar",
};

export const POST_AUTH_REDIRECT_KEY = "cl_post_auth_redirect";
export const ACTIVE_WORKSPACE_OWNER_KEY = "cl_active_workspace_owner";

export interface WorkspaceShareItem {
  id: string;
  ownerId: string;
  ownerName: string;
  memberId: string | null;
  memberName: string | null;
  memberEmail: string | null;
  inviteToken: string;
  role: ShareRole;
  allowedModules: ShareableModuleId[];
  status: ShareStatus;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceParticipant {
  id: string;
  name: string;
  initials: string;
  role: "owner" | "editor" | "viewer";
  allowedModules: ShareableModuleId[];
}

export interface SharedWorkspaceSummary {
  shareId: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string | null;
  role: ShareRole;
  allowedModules: ShareableModuleId[];
  joinedAt: string;
  realtimeTopic?: string;
  participants?: WorkspaceParticipant[];
}

export interface PendingInviteForMe {
  id: string;
  ownerId: string;
  ownerName: string;
  inviteToken: string;
  role: ShareRole;
  allowedModules: ShareableModuleId[];
  createdAt: string;
}

export interface InvitePreview {
  status: ShareStatus;
  role: ShareRole;
  allowedModules: ShareableModuleId[];
  ownerName: string;
  requiresEmailMatch: boolean;
  maskedEmail: string | null;
}

export interface ActivityLogEntry {
  id: string;
  workspaceOwnerId: string;
  actorId: string;
  actorName: string;
  module: ShareableModuleId | "workspace";
  action: ActivityAction;
  entityTitle: string;
  entityId?: string | null;
  entryType?: "log" | "comment";
  details?: string | null;
  createdAt: string;
}

export interface OnlinePeer {
  userId: string;
  name: string;
  initials: string;
  activeModule: string;
}

export interface ActorSummary {
  id: string;
  name: string;
}

export interface ActivitySummaryResponse {
  ok: true;
  entries: ActivityLogEntry[];
  actorDailyCounts: Record<string, Record<string, number>>;
  actors: ActorSummary[];
}

const INVITE_TOKEN_RE = /^[A-Za-z0-9_-]{8,128}$/;
const INVITE_REDIRECT_PATH_RE = /^\/convite\/[A-Za-z0-9_-]{8,128}$/;
const SHAREABLE_MODULE_SET = new Set<string>(SHAREABLE_MODULES);

export function isValidInviteToken(token: unknown): token is string {
  return typeof token === "string" && INVITE_TOKEN_RE.test(token.trim());
}

export function sanitizeInviteRedirectPath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!INVITE_REDIRECT_PATH_RE.test(trimmed)) return null;
  return trimmed;
}

export function isValidShareableModule(
  value: unknown
): value is ShareableModuleId {
  return typeof value === "string" && SHAREABLE_MODULE_SET.has(value);
}

export function isValidShareRole(value: unknown): value is ShareRole {
  return value === "viewer" || value === "editor";
}

export interface ActorActivityMatchTarget {
  id: string;
  title: string;
  createdById?: string;
  updatedById?: string;
  completedById?: string;
  updatedByName?: string;
  activityHistory?: Array<{ actorId: string }>;
}

export function matchesActorActivity(
  item: ActorActivityMatchTarget,
  actorId: string,
  actorName?: string | null,
  activityEntries?: ActivityLogEntry[]
): boolean {
  if (!actorId) return false;

  if (
    item.createdById === actorId ||
    item.updatedById === actorId ||
    item.completedById === actorId
  ) {
    return true;
  }

  if (item.activityHistory?.some((entry) => entry.actorId === actorId)) {
    return true;
  }

  if (
    activityEntries?.some(
      (entry) =>
        entry.actorId === actorId &&
        ((Boolean(entry.entityId) && entry.entityId === item.id) ||
          (Boolean(entry.entityTitle) && entry.entityTitle === item.title))
    )
  ) {
    return true;
  }

  if (
    actorName &&
    !item.createdById &&
    !item.updatedById &&
    !item.completedById &&
    item.updatedByName?.trim().toLowerCase() === actorName.trim().toLowerCase()
  ) {
    return true;
  }

  return false;
}
