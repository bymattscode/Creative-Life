import type { TeamRole } from "./roles";
export type { TeamRole } from "./roles";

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
export type TeamStatus = "active" | "archived";
export type TeamDataSource = "blank" | "copy_personal";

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
  viewer: "Membro",
  editor: "Editor",
};

export const POST_AUTH_REDIRECT_KEY = "cl_post_auth_redirect";
export const ACTIVE_WORKSPACE_OWNER_KEY = "cl_active_workspace_owner";
export const ACTIVE_TEAM_ID_KEY = "cl_active_team_id";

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
  avatarUrl?: string | null;
  role: "owner" | "admin" | "editor" | "member" | "viewer";
  allowedModules: ShareableModuleId[];
}

export interface TeamMemberItem {
  id: string;
  teamId: string;
  userId: string | null;
  name: string | null;
  email: string | null;
  avatarUrl?: string | null;
  inviteToken: string;
  role: TeamRole;
  allowedModules: ShareableModuleId[];
  status: ShareStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TeamWorkspaceSummary {
  id: string;
  name: string;
  ownerId: string;
  ownerName: string;
  ownerAvatarUrl?: string | null;
  myRole: TeamRole;
  status: TeamStatus;
  allowedModules: ShareableModuleId[];
  myAllowedModules: ShareableModuleId[];
  members: TeamMemberItem[];
  participants: WorkspaceParticipant[];
  acceptedOthersCount: number;
  realtimeTopic: string;
  createdAt: string;
  updatedAt: string;
}

export interface PendingTeamInviteForMe {
  id: string;
  teamId: string;
  teamName: string;
  ownerId: string;
  ownerName: string;
  ownerAvatarUrl?: string | null;
  inviteToken: string;
  role: TeamRole;
  allowedModules: ShareableModuleId[];
  createdAt: string;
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
  role: ShareRole | TeamRole;
  allowedModules: ShareableModuleId[];
  ownerName: string;
  ownerAvatarUrl?: string | null;
  teamName?: string | null;
  inviteKind?: "team" | "legacy";
  requiresEmailMatch: boolean;
  maskedEmail: string | null;
}

export interface ActivityLogEntry {
  id: string;
  workspaceOwnerId: string;
  teamId?: string | null;
  actorId: string;
  actorName: string;
  actorAvatarUrl?: string | null;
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
  avatarUrl?: string | null;
  activeModule: string;
}

export interface ActorSummary {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

export interface ActivitySummaryResponse {
  ok: true;
  entries: ActivityLogEntry[];
  actorDailyCounts: Record<string, Record<string, number>>;
  actors: ActorSummary[];
}

const INVITE_TOKEN_RE = /^[A-Za-z0-9_-]{8,128}$/;
const INVITE_REDIRECT_PATH_RE = /^\/convite\/[A-Za-z0-9_-]{8,128}$/;
const IPV4_LITERAL_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const SHAREABLE_MODULE_SET = new Set<string>(SHAREABLE_MODULES);

export function sanitizePublicAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    const hostname = parsed.hostname.toLowerCase();
    if (
      !hostname ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "[::1]" ||
      hostname.startsWith("[") ||
      hostname.includes(":") ||
      IPV4_LITERAL_RE.test(hostname) ||
      !hostname.includes(".")
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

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
