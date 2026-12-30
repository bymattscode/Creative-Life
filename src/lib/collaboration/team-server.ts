import type { SupabaseClient } from "@supabase/supabase-js";
import {
  canInviteTeamMembers,
  isValidTeamRole,
  TEAM_ROLE_RANK,
  type TeamRole,
} from "./roles";
import {
  computeParticipantInitials,
  computeTeamRealtimeTopic,
  isValidUuid,
  sanitizeAllowedModules,
  type ResolvedUserDisplay,
} from "./server";
import type {
  ShareableModuleId,
  ShareStatus,
  TeamMemberItem,
  TeamStatus,
  TeamWorkspaceSummary,
  WorkspaceParticipant,
} from "./types";

export const MIGRATION_0007_REQUIRED_ERROR =
  "Quadros de equipe indisponíveis até a aplicação da migration 0007 no banco de dados.";

export const MAX_TEAM_PAYLOAD_BYTES = 5 * 1024 * 1024;
const MAX_TASKS_COUNT = 5000;
const MAX_COLLECTION_COUNT = 1000;
const MAX_ASSIGNEES_PER_ITEM = 20;
const MAX_ACTIVITY_HISTORY_PER_ITEM = 100;

export const FORBIDDEN_JSON_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

export interface RawTeamWorkspaceRow {
  id: string;
  name: string;
  owner_id: string;
  allowed_modules: string[] | null;
  status: string;
  state?: unknown;
  created_at: string;
  updated_at: string;
}

export interface RawTeamMemberRow {
  id: string;
  team_id: string;
  user_id: string | null;
  invited_email: string | null;
  invite_token: string;
  role: string;
  allowed_modules: string[] | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export function normalizeTeamStatus(raw: unknown): TeamStatus {
  return raw === "archived" ? "archived" : "active";
}

export function normalizeTeamRole(raw: unknown): TeamRole {
  return isValidTeamRole(raw) ? raw : "member";
}

export function normalizeShareStatus(raw: unknown): ShareStatus {
  if (raw === "accepted" || raw === "revoked" || raw === "pending") {
    return raw;
  }
  return "pending";
}

function exceedsPerItemLimits(items: unknown): boolean {
  if (!Array.isArray(items)) return false;
  for (const item of items) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    if (
      Array.isArray(record.assignees) &&
      record.assignees.length > MAX_ASSIGNEES_PER_ITEM
    ) {
      return true;
    }
    if (
      Array.isArray(record.activityHistory) &&
      record.activityHistory.length > MAX_ACTIVITY_HISTORY_PER_ITEM
    ) {
      return true;
    }
  }
  return false;
}

export function exceedsTeamWorkspaceLimits(
  rawState: Record<string, unknown>
): boolean {
  if (
    Array.isArray(rawState.tasks) &&
    rawState.tasks.length > MAX_TASKS_COUNT
  ) {
    return true;
  }
  const boundedKeys = [
    "taskCategories",
    "routineBlocks",
    "habits",
    "goalCategories",
    "goals",
    "books",
    "quotes",
    "notes",
    "contentItems",
  ] as const;

  for (const key of boundedKeys) {
    const val = rawState[key];
    if (Array.isArray(val) && val.length > MAX_COLLECTION_COUNT) {
      return true;
    }
  }

  if (
    exceedsPerItemLimits(rawState.tasks) ||
    exceedsPerItemLimits(rawState.contentItems)
  ) {
    return true;
  }

  return false;
}

export interface ResolvedTeamAccess {
  team: RawTeamWorkspaceRow;
  memberRow: RawTeamMemberRow | null;
  role: TeamRole;
  teamAllowedModules: ShareableModuleId[];
  myAllowedModules: ShareableModuleId[];
}

/**
 * Verifies whether userId is an active participant (owner or accepted member) of teamId.
 */
export async function resolveTeamAccess(
  admin: SupabaseClient,
  teamId: string,
  userId: string,
  includeState = false
): Promise<{
  access: ResolvedTeamAccess | null;
  errorCode?: string;
}> {
  const selectCols = includeState
    ? "id, name, owner_id, allowed_modules, status, state, created_at, updated_at"
    : "id, name, owner_id, allowed_modules, status, created_at, updated_at";

  const { data: teamData, error: teamError } = await admin
    .from("team_workspaces")
    .select(selectCols)
    .eq("id", teamId)
    .maybeSingle();

  if (teamError) {
    return { access: null, errorCode: teamError.code };
  }
  if (!teamData) {
    return { access: null };
  }

  const team = teamData as unknown as RawTeamWorkspaceRow;
  const teamAllowedModules = sanitizeAllowedModules(team.allowed_modules);

  const { data: memberData, error: memberError } = await admin
    .from("team_members")
    .select(
      "id, team_id, user_id, invited_email, invite_token, role, allowed_modules, status, created_at, updated_at"
    )
    .eq("team_id", teamId)
    .eq("user_id", userId)
    .eq("status", "accepted")
    .maybeSingle();

  if (memberError) {
    return { access: null, errorCode: memberError.code };
  }

  const memberRow = (memberData as RawTeamMemberRow | null) ?? null;

  if (team.owner_id === userId) {
    return {
      access: {
        team,
        memberRow,
        role: "owner",
        teamAllowedModules,
        myAllowedModules: teamAllowedModules,
      },
    };
  }

  if (!memberRow) {
    return { access: null };
  }

  const teamAllowedSet = new Set(teamAllowedModules);
  const myAllowedModules = sanitizeAllowedModules(
    memberRow.allowed_modules
  ).filter((mod) => teamAllowedSet.has(mod));

  if (myAllowedModules.length === 0) {
    return { access: null };
  }

  const role = normalizeTeamRole(memberRow.role);
  return {
    access: {
      team,
      memberRow,
      role: role === "owner" ? "admin" : role,
      teamAllowedModules,
      myAllowedModules,
    },
  };
}

export function buildTeamWorkspaceSummary(params: {
  team: RawTeamWorkspaceRow;
  allTeamMembers: RawTeamMemberRow[];
  callerUserId: string;
  profileMap: Map<string, ResolvedUserDisplay>;
}): TeamWorkspaceSummary | null {
  const { team, allTeamMembers, callerUserId, profileMap } = params;
  const teamAllowedModules = sanitizeAllowedModules(team.allowed_modules);
  const teamAllowedSet = new Set(teamAllowedModules);

  const activeRows = allTeamMembers.filter(
    (m) => m.status === "accepted" || m.status === "pending"
  );
  const acceptedRows = activeRows.filter((m) => m.status === "accepted");

  const isOwner = team.owner_id === callerUserId;
  const callerMemberRow = acceptedRows.find((m) => m.user_id === callerUserId);

  if (!isOwner && !callerMemberRow) {
    return null;
  }

  const myRole: TeamRole = isOwner
    ? "owner"
    : normalizeTeamRole(callerMemberRow?.role) === "owner"
      ? "admin"
      : normalizeTeamRole(callerMemberRow?.role);

  const myAllowedModules = isOwner
    ? teamAllowedModules
    : sanitizeAllowedModules(callerMemberRow?.allowed_modules).filter((mod) =>
        teamAllowedSet.has(mod)
      );

  if (myAllowedModules.length === 0) {
    return null;
  }

  const myAllowedSet = new Set(myAllowedModules);
  const canSeeAllMembers = canInviteTeamMembers(myRole);

  const ownerInfo = profileMap.get(team.owner_id);
  const ownerName = ownerInfo?.name ?? "Proprietário";
  const ownerAvatarUrl = ownerInfo?.avatarUrl ?? null;

  // Build accepted member IDs for HMAC realtime topic rotation
  const acceptedMemberIds = acceptedRows
    .map((m) => m.id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  const realtimeTopic = computeTeamRealtimeTopic(team.id, acceptedMemberIds);

  // Build participants (owner + accepted members visible to caller)
  const participants: WorkspaceParticipant[] = [
    {
      id: team.owner_id,
      name: ownerName,
      initials: computeParticipantInitials(ownerName),
      avatarUrl: ownerAvatarUrl,
      role: "owner",
      allowedModules: canSeeAllMembers
        ? [...teamAllowedModules]
        : [...myAllowedModules],
    },
  ];
  const seenParticipantIds = new Set<string>([team.owner_id]);

  let acceptedOthersCount = 0;
  const countedOthers = new Set<string>();

  for (const row of acceptedRows) {
    const uid = typeof row.user_id === "string" ? row.user_id.trim() : "";
    if (!uid || !isValidUuid(uid)) continue;
    if (uid !== team.owner_id && !countedOthers.has(uid)) {
      countedOthers.add(uid);
      acceptedOthersCount += 1;
    }

    if (seenParticipantIds.has(uid)) continue;

    const peerModules = sanitizeAllowedModules(row.allowed_modules).filter(
      (mod) => teamAllowedSet.has(mod)
    );
    const visibleModules = canSeeAllMembers
      ? peerModules
      : peerModules.filter((mod) => myAllowedSet.has(mod));

    if (visibleModules.length === 0 && uid !== callerUserId) continue;

    seenParticipantIds.add(uid);
    const info = profileMap.get(uid);
    const peerName = info?.name ?? "Colaborador";
    const peerRole = normalizeTeamRole(row.role);

    participants.push({
      id: uid,
      name: peerName,
      initials: computeParticipantInitials(peerName),
      avatarUrl: info?.avatarUrl ?? null,
      role: peerRole === "owner" ? "admin" : peerRole,
      allowedModules:
        visibleModules.length > 0 ? visibleModules : [...myAllowedModules],
    });
  }

  // Sort participants by role rank descending, then name
  participants.sort((a, b) => {
    const rankA = isValidTeamRole(a.role) ? TEAM_ROLE_RANK[a.role] : 0;
    const rankB = isValidTeamRole(b.role) ? TEAM_ROLE_RANK[b.role] : 0;
    if (rankA !== rankB) return rankB - rankA;
    return a.name.localeCompare(b.name, "pt-BR");
  });

  // Full members list ONLY for owner/admin (privacy: editors/members see only module-intersected participants)
  const members: TeamMemberItem[] = canSeeAllMembers
    ? activeRows
        .map((row): TeamMemberItem => {
          const uid = row.user_id;
          const info = uid ? profileMap.get(uid) : null;
          const effectiveRole: TeamRole =
            uid && uid === team.owner_id ? "owner" : normalizeTeamRole(row.role);
          return {
            id: row.id,
            teamId: row.team_id,
            userId: uid,
            name: info?.name ?? null,
            email: row.invited_email ?? info?.email ?? null,
            avatarUrl: info?.avatarUrl ?? null,
            inviteToken: row.invite_token,
            role: effectiveRole,
            allowedModules: sanitizeAllowedModules(row.allowed_modules).filter(
              (mod) => teamAllowedSet.has(mod)
            ),
            status: normalizeShareStatus(row.status),
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          };
        })
        .sort((a, b) => {
          if (a.status !== b.status) {
            return a.status === "accepted" ? -1 : 1;
          }
          const rankDiff = TEAM_ROLE_RANK[b.role] - TEAM_ROLE_RANK[a.role];
          if (rankDiff !== 0) return rankDiff;
          return (a.name ?? a.email ?? "").localeCompare(
            b.name ?? b.email ?? "",
            "pt-BR"
          );
        })
    : [];

  return {
    id: team.id,
    name: team.name,
    ownerId: team.owner_id,
    ownerName,
    ownerAvatarUrl,
    myRole,
    status: normalizeTeamStatus(team.status),
    allowedModules: teamAllowedModules,
    myAllowedModules,
    members,
    participants,
    acceptedOthersCount,
    realtimeTopic,
    createdAt: team.created_at,
    updatedAt: team.updated_at,
  };
}
