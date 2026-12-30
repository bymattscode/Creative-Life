import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createEmptyState } from "@/lib/storage/demo-data";
import { migrateState } from "@/lib/storage/local-storage-repo";
import type {
  AppState,
  CollaborativeAssignee,
  ContentItem,
  Goal2027,
  ItemActivityEntry,
  NoteItem,
  TaskItem,
} from "@/lib/storage/types";
import {
  isValidShareableModule,
  SHAREABLE_MODULES,
  type ActivityAction,
  type ShareableModuleId,
} from "./types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const IPV4_LITERAL_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const CONTROL_AND_BIDI_RE =
  /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g;

export function isMissingTableError(code: string | undefined): boolean {
  return code === "PGRST205" || code === "42P01";
}

export function isMissingColumnError(code: string | undefined): boolean {
  return code === "42703" || code === "PGRST204";
}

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

export function getRequestOrigin(request: Request): string {
  try {
    if (process.env.VERCEL === "1") {
      const proto =
        request.headers
          .get("x-forwarded-proto")
          ?.split(",")[0]
          ?.trim()
          .toLowerCase() || "https";
      const host =
        request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
        request.headers.get("host")?.split(",")[0]?.trim();
      if (host && (proto === "https" || proto === "http")) {
        return new URL(`${proto}://${host}`).origin;
      }
    }
    return new URL(request.url).origin;
  } catch {
    return "https://creativelife.vercel.app";
  }
}

export function sanitizeTeamName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw.replace(CONTROL_AND_BIDI_RE, "").replace(/\s+/g, " ").trim();
  return cleaned.slice(0, 80);
}

const VALID_ACTIONS = new Set<ActivityAction>([
  "created",
  "updated",
  "completed",
  "deleted",
  "moved",
  "joined",
  "commented",
]);

export function isValidUuid(raw: unknown): raw is string {
  return typeof raw === "string" && UUID_RE.test(raw.trim());
}

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned || cleaned.length > 254 || !EMAIL_RE.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function maskEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0 || atIndex === trimmed.length - 1) return null;
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (local.length <= 1) {
    return `${local}***@${domain}`;
  }
  if (local.length <= 3) {
    return `${local[0]}***@${domain}`;
  }
  return `${local.slice(0, 2)}***@${domain}`;
}

export function sanitizeAllowedModules(input: unknown): ShareableModuleId[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<ShareableModuleId>();
  const ordered: ShareableModuleId[] = [];
  for (const item of input) {
    if (isValidShareableModule(item) && !seen.has(item)) {
      seen.add(item);
    }
  }
  for (const mod of SHAREABLE_MODULES) {
    if (seen.has(mod)) {
      ordered.push(mod);
    }
  }
  return ordered;
}

export function isValidActivityAction(raw: unknown): raw is ActivityAction {
  return typeof raw === "string" && VALID_ACTIONS.has(raw as ActivityAction);
}

export function sanitizeActorName(raw: unknown, fallback = "Colaborador"): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw.replace(CONTROL_AND_BIDI_RE, "").replace(/\s+/g, " ").trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, 80);
}

export function sanitizeEntityTitle(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw.replace(CONTROL_AND_BIDI_RE, "").replace(/\s+/g, " ").trim();
  return cleaned.slice(0, 160);
}

export function sanitizeActivityEntityId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(CONTROL_AND_BIDI_RE, "").trim();
  if (!cleaned) return null;
  return cleaned.slice(0, 80);
}

export function sanitizeActivityDetails(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, 500);
}

export function computeParticipantInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return "CL";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getClientIpFromRequest(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function isPlaceholderName(name: string | null | undefined): boolean {
  if (!name) return true;
  const lower = name.trim().toLowerCase();
  return !lower || lower === "creativo" || lower === "criador";
}

function fallbackNameFromEmail(email: string | null | undefined): string {
  if (!email) return "Usuário";
  const local = email.split("@")[0]?.trim();
  if (!local) return "Usuário";
  return sanitizeActorName(local, "Usuário");
}

export function computeRealtimeRoomTopic(
  ownerId: string,
  acceptedShareIds: string[]
): string {
  const secret =
    process.env.CRON_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "creative-life-realtime-room";
  const sortedIds = [...acceptedShareIds]
    .filter((id) => typeof id === "string" && id.trim().length > 0)
    .sort()
    .join(",");
  const digest = createHmac("sha256", secret)
    .update(`${ownerId}:${sortedIds}`)
    .digest("hex");
  return `workspace-collab:${digest.slice(0, 24)}`;
}

export function computeTeamRealtimeTopic(
  teamId: string,
  acceptedMemberIds: string[]
): string {
  const secret =
    process.env.CRON_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "creative-life-realtime-room";
  const sortedIds = [...acceptedMemberIds]
    .filter((id) => typeof id === "string" && id.trim().length > 0)
    .sort()
    .join(",");
  const digest = createHmac("sha256", secret)
    .update(`team:${teamId}:${sortedIds}`)
    .digest("hex");
  return `team-collab:${digest.slice(0, 24)}`;
}

export interface ResolvedUserDisplay {
  name: string;
  email: string | null;
  hasExplicitName: boolean;
  avatarUrl: string | null;
}

export async function resolveUserDisplayProfiles(
  admin: SupabaseClient,
  userIds: string[]
): Promise<Map<string, ResolvedUserDisplay>> {
  const result = new Map<string, ResolvedUserDisplay>();
  const uniqueIds = Array.from(
    new Set(userIds.filter((id): id is string => isValidUuid(id)))
  );

  if (uniqueIds.length === 0) {
    return result;
  }

  const foundName = new Map<string, string>();
  const foundEmail = new Map<string, string>();
  const foundAvatar = new Map<string, string>();

  // 1. Primary source: public.user_profiles (graceful fallback if avatar_url column 42703 is missing)
  try {
    const primaryRes = await admin
      .from("user_profiles")
      .select("user_id, full_name, email, avatar_url")
      .in("user_id", uniqueIds);

    let profileRows: Array<Record<string, unknown>> | null = Array.isArray(
      primaryRes.data
    )
      ? (primaryRes.data as Array<Record<string, unknown>>)
      : null;

    if (isMissingColumnError(primaryRes.error?.code)) {
      const fallbackRes = await admin
        .from("user_profiles")
        .select("user_id, full_name, email")
        .in("user_id", uniqueIds);
      profileRows = Array.isArray(fallbackRes.data)
        ? (fallbackRes.data as Array<Record<string, unknown>>)
        : null;
    }

    if (profileRows) {
      for (const row of profileRows) {
        const uid = typeof row.user_id === "string" ? row.user_id : "";
        if (!uid) continue;
        if (typeof row.full_name === "string" && !isPlaceholderName(row.full_name)) {
          foundName.set(uid, sanitizeActorName(row.full_name));
        }
        if (typeof row.email === "string" && row.email.trim()) {
          foundEmail.set(uid, row.email.trim().toLowerCase());
        }
        const safeAvatar = sanitizePublicAvatarUrl(row.avatar_url);
        if (safeAvatar) {
          foundAvatar.set(uid, safeAvatar);
        }
      }
    }
  } catch {
    // Fallback gracefully
  }

  // 2. Fallback name from public.user_workspace.state.profile.name
  const missingNameIds = uniqueIds.filter((id) => !foundName.has(id));
  if (missingNameIds.length > 0) {
    try {
      const { data: workspaces } = await admin
        .from("user_workspace")
        .select("user_id, state")
        .in("user_id", missingNameIds);

      if (Array.isArray(workspaces)) {
        for (const row of workspaces) {
          const uid = typeof row.user_id === "string" ? row.user_id : "";
          if (!uid) continue;
          const rawState =
            row.state && typeof row.state === "object" && !Array.isArray(row.state)
              ? (row.state as Record<string, unknown>)
              : null;
          const rawProfile =
            rawState?.profile &&
            typeof rawState.profile === "object" &&
            !Array.isArray(rawState.profile)
              ? (rawState.profile as Record<string, unknown>)
              : null;
          const profileName =
            typeof rawProfile?.name === "string" ? rawProfile.name : null;
          if (profileName && !isPlaceholderName(profileName)) {
            foundName.set(uid, sanitizeActorName(profileName));
          }
        }
      }
    } catch {
      // Fallback gracefully
    }
  }

  // 3. Final fallback from auth.admin.getUserById for any missing name, email or avatarUrl
  const missingAuthIds = uniqueIds.filter(
    (id) => !foundName.has(id) || !foundEmail.has(id) || !foundAvatar.has(id)
  );
  if (missingAuthIds.length > 0) {
    await Promise.all(
      missingAuthIds.map(async (uid) => {
        try {
          const { data } = await admin.auth.admin.getUserById(uid);
          const authUser = data?.user;
          if (!authUser) return;
          if (!foundEmail.has(uid) && authUser.email) {
            foundEmail.set(uid, authUser.email.trim().toLowerCase());
          }
          const meta =
            authUser.user_metadata && typeof authUser.user_metadata === "object"
              ? (authUser.user_metadata as Record<string, unknown>)
              : {};
          if (!foundName.has(uid)) {
            const metaName =
              typeof meta.full_name === "string"
                ? meta.full_name
                : typeof meta.name === "string"
                  ? meta.name
                  : null;
            if (metaName && !isPlaceholderName(metaName)) {
              foundName.set(uid, sanitizeActorName(metaName));
            }
          }
          if (!foundAvatar.has(uid)) {
            const metaAvatar =
              sanitizePublicAvatarUrl(meta.avatar_url) ??
              sanitizePublicAvatarUrl(meta.picture);
            if (metaAvatar) {
              foundAvatar.set(uid, metaAvatar);
            }
          }
        } catch {
          // Ignore individual lookup errors
        }
      })
    );
  }

  for (const uid of uniqueIds) {
    const email = foundEmail.get(uid) ?? null;
    const explicit = foundName.get(uid);
    const name = explicit ?? fallbackNameFromEmail(email);
    const avatarUrl = foundAvatar.get(uid) ?? null;
    result.set(uid, {
      name,
      email,
      hasExplicitName: Boolean(explicit),
      avatarUrl,
    });
  }

  return result;
}

/**
 * Slices an owner's AppState to ONLY the modules explicitly granted in allowedModules.
 * Every non-allowed module is zeroed so private data never leaves the server.
 */
export function pickAllowedWorkspaceState(
  fullState: AppState,
  allowedModules: ShareableModuleId[],
  ownerName: string
): AppState {
  const allowed = new Set<ShareableModuleId>(allowedModules);
  const base = createEmptyState();

  return {
    schemaVersion: fullState.schemaVersion,
    profile: {
      name: sanitizeActorName(ownerName, "Espaço compartilhado"),
      waterGoalMl: allowed.has("habits") ? fullState.profile.waterGoalMl : 2500,
      onboardingCompleted: true,
      enabledModules: [...allowedModules],
      yearlyBooksGoal: allowed.has("reading")
        ? fullState.profile.yearlyBooksGoal
        : 12,
      createdAt: fullState.profile.createdAt,
    },
    taskCategories: allowed.has("week") ? fullState.taskCategories : [],
    tasks: allowed.has("week")
      ? fullState.tasks.map((task) => {
          const rest = { ...task };
          delete rest.googleEventId;
          return rest;
        })
      : [],
    routineBlocks: allowed.has("week") ? fullState.routineBlocks : [],
    habits: allowed.has("habits") ? fullState.habits : [],
    habitLogs: allowed.has("habits") ? fullState.habitLogs : {},
    goalCategories: allowed.has("goals")
      ? fullState.goalCategories
      : base.goalCategories,
    goals: allowed.has("goals") ? fullState.goals : [],
    books: allowed.has("reading") ? fullState.books : [],
    quotes: allowed.has("reading") ? fullState.quotes : [],
    notes: allowed.has("notes") ? fullState.notes : [],
    contentItems: allowed.has("content") ? fullState.contentItems : [],
  };
}

export type AuthorizedAssigneeEntry =
  | string
  | { name: string; avatarUrl?: string | null };

export interface MergeWorkspaceSecurityOptions {
  editorActor?: {
    id: string;
    name: string;
    avatarUrl?: string | null;
  };
  authorizedParticipantsByModule?: {
    week?: Map<string, AuthorizedAssigneeEntry>;
    content?: Map<string, AuthorizedAssigneeEntry>;
  };
}

const MAX_CANONICAL_ASSIGNEES = 20;
const MAX_CANONICAL_HISTORY = 100;

function mergeImmutableActivityHistory(
  existingHistory: ItemActivityEntry[] | undefined,
  incomingHistory: ItemActivityEntry[] | undefined,
  editorActor?: { id: string; name: string; avatarUrl?: string | null }
): ItemActivityEntry[] | undefined {
  const existingList = Array.isArray(existingHistory) ? existingHistory : [];
  const incomingList = Array.isArray(incomingHistory) ? incomingHistory : [];

  const existingIds = new Set<string>();
  const preserved: ItemActivityEntry[] = [];
  for (const entry of existingList) {
    if (!entry?.id || existingIds.has(entry.id)) continue;
    existingIds.add(entry.id);
    preserved.push(entry);
  }

  const additions: ItemActivityEntry[] = [];
  const seenNewIds = new Set<string>();
  const safeEditorAvatar = editorActor
    ? sanitizePublicAvatarUrl(editorActor.avatarUrl)
    : null;
  for (const entry of incomingList) {
    if (!entry?.id || existingIds.has(entry.id) || seenNewIds.has(entry.id)) {
      continue;
    }
    seenNewIds.add(entry.id);
    additions.push(
      editorActor
        ? {
            ...entry,
            actorId: editorActor.id,
            actorName: sanitizeActorName(editorActor.name, "Colaborador"),
            ...(safeEditorAvatar ? { actorAvatarUrl: safeEditorAvatar } : {}),
          }
        : entry
    );
  }

  const combined = [...additions, ...preserved];
  if (combined.length === 0) return undefined;
  combined.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return combined.slice(0, MAX_CANONICAL_HISTORY);
}

function canonicalizeAssignees(
  incomingAssignees: CollaborativeAssignee[] | undefined,
  existingAssignees: CollaborativeAssignee[] | undefined,
  authorizedMap?: Map<string, AuthorizedAssigneeEntry>
): CollaborativeAssignee[] | undefined {
  if (!Array.isArray(incomingAssignees) || incomingAssignees.length === 0) {
    return undefined;
  }

  const existingMap = new Map<string, CollaborativeAssignee>(
    (existingAssignees ?? []).map((a) => [a.id, a])
  );
  const seen = new Set<string>();
  const result: CollaborativeAssignee[] = [];

  for (const candidate of incomingAssignees) {
    if (result.length >= MAX_CANONICAL_ASSIGNEES) break;
    if (!candidate?.id || seen.has(candidate.id)) continue;

    if (authorizedMap) {
      const authorized = authorizedMap.get(candidate.id);
      if (authorized) {
        const canonicalName =
          typeof authorized === "string" ? authorized : authorized.name;
        const canonicalAvatar =
          typeof authorized === "string"
            ? undefined
            : sanitizePublicAvatarUrl(authorized.avatarUrl) ?? undefined;
        seen.add(candidate.id);
        result.push(
          canonicalAvatar
            ? {
                id: candidate.id,
                name: canonicalName,
                avatarUrl: canonicalAvatar,
              }
            : { id: candidate.id, name: canonicalName }
        );
        continue;
      }
      const preservedExMember = existingMap.get(candidate.id);
      if (preservedExMember) {
        seen.add(candidate.id);
        result.push(preservedExMember);
      }
      continue;
    }

    const safeAvatar = sanitizePublicAvatarUrl(candidate.avatarUrl);
    seen.add(candidate.id);
    result.push({
      id: candidate.id,
      name: sanitizeActorName(candidate.name, "Colaborador"),
      ...(safeAvatar ? { avatarUrl: safeAvatar } : {}),
    });
  }

  return result.length > 0 ? result : undefined;
}

function taskSemanticSignature(task: TaskItem): string {
  const {
    createdById: _cb,
    updatedById: _ub,
    completedById: _comp,
    updatedByName: _un,
    updatedAt: _ua,
    googleEventId: _ge,
    ...rest
  } = task;
  void _cb;
  void _ub;
  void _comp;
  void _un;
  void _ua;
  void _ge;
  return JSON.stringify(rest);
}

function contentSemanticSignature(item: ContentItem): string {
  const {
    createdById: _cb,
    updatedById: _ub,
    updatedByName: _un,
    updatedAt: _ua,
    ...rest
  } = item;
  void _cb;
  void _ub;
  void _un;
  void _ua;
  return JSON.stringify(rest);
}

function goalSemanticSignature(goal: Goal2027): string {
  const rest = { ...goal };
  delete rest.updatedByName;
  delete rest.updatedAt;
  return JSON.stringify(rest);
}

function noteSemanticSignature(note: NoteItem): string {
  const { updatedByName: _u, updatedAt: _ua, ...rest } = note;
  void _u;
  void _ua;
  return JSON.stringify(rest);
}

/**
 * Merges ONLY allowed module slices from incomingState into the owner's latest AppState.
 * Never mutates owner's profile or any non-authorized modules.
 * Enforces append-only immutable activityHistory, server-derived authorship, and canonical assignees.
 */
export function mergeAllowedWorkspaceState(
  currentOwnerState: AppState,
  incomingRawState: Partial<AppState>,
  allowedModules: ShareableModuleId[],
  security?: MergeWorkspaceSecurityOptions
): AppState {
  const normalizedIncoming = migrateState(incomingRawState);
  const allowed = new Set<ShareableModuleId>(allowedModules);
  const editorActor = security?.editorActor
    ? {
        id: security.editorActor.id,
        name: sanitizeActorName(security.editorActor.name, "Colaborador"),
        avatarUrl: sanitizePublicAvatarUrl(security.editorActor.avatarUrl),
      }
    : undefined;

  const existingTasksById = new Map<string, TaskItem>();
  for (const task of currentOwnerState.tasks) {
    existingTasksById.set(task.id, task);
  }

  const weekParticipants = security?.authorizedParticipantsByModule?.week;
  const mergedTasks = allowed.has("week")
    ? normalizedIncoming.tasks.map((task) => {
        const prevTask = existingTasksById.get(task.id);
        const nextTask: TaskItem = {
          ...task,
          assignees: canonicalizeAssignees(
            task.assignees,
            prevTask?.assignees,
            weekParticipants
          ),
          activityHistory: mergeImmutableActivityHistory(
            prevTask?.activityHistory,
            task.activityHistory,
            editorActor
          ),
        };

        if (prevTask?.googleEventId) {
          nextTask.googleEventId = prevTask.googleEventId;
        } else {
          delete nextTask.googleEventId;
        }

        if (editorActor) {
          if (!prevTask) {
            nextTask.createdById = editorActor.id;
            nextTask.updatedById = editorActor.id;
            nextTask.updatedByName = editorActor.name;
            const startedCompleted =
              nextTask.completed ||
              (nextTask.completedDates?.length ?? 0) > 0;
            nextTask.completedById = startedCompleted
              ? editorActor.id
              : undefined;
          } else {
            const changed =
              taskSemanticSignature(prevTask) !==
              taskSemanticSignature(nextTask);
            if (changed) {
              nextTask.createdById = prevTask.createdById;
              nextTask.updatedById = editorActor.id;
              nextTask.updatedByName = editorActor.name;

              const markedDone =
                (!prevTask.completed && nextTask.completed) ||
                (nextTask.completedDates?.length ?? 0) >
                  (prevTask.completedDates?.length ?? 0);
              const unmarkedDone = prevTask.completed && !nextTask.completed;
              if (markedDone) {
                nextTask.completedById = editorActor.id;
              } else if (unmarkedDone) {
                nextTask.completedById = undefined;
              } else {
                nextTask.completedById = prevTask.completedById;
              }
            } else {
              nextTask.createdById = prevTask.createdById;
              nextTask.updatedById = prevTask.updatedById;
              nextTask.completedById = prevTask.completedById;
              nextTask.updatedByName = prevTask.updatedByName;
              nextTask.updatedAt = prevTask.updatedAt;
            }
          }
        }

        return nextTask;
      })
    : currentOwnerState.tasks;

  const existingContentById = new Map<string, ContentItem>();
  for (const item of currentOwnerState.contentItems) {
    existingContentById.set(item.id, item);
  }

  const contentParticipants = security?.authorizedParticipantsByModule?.content;
  const mergedContent = allowed.has("content")
    ? normalizedIncoming.contentItems.map((item) => {
        const prevItem = existingContentById.get(item.id);
        const nextItem: ContentItem = {
          ...item,
          assignees: canonicalizeAssignees(
            item.assignees,
            prevItem?.assignees,
            contentParticipants
          ),
          activityHistory: mergeImmutableActivityHistory(
            prevItem?.activityHistory,
            item.activityHistory,
            editorActor
          ),
        };

        if (editorActor) {
          if (!prevItem) {
            nextItem.createdById = editorActor.id;
            nextItem.updatedById = editorActor.id;
            nextItem.updatedByName = editorActor.name;
          } else {
            const changed =
              contentSemanticSignature(prevItem) !==
              contentSemanticSignature(nextItem);
            if (changed) {
              nextItem.createdById = prevItem.createdById;
              nextItem.updatedById = editorActor.id;
              nextItem.updatedByName = editorActor.name;
            } else {
              nextItem.createdById = prevItem.createdById;
              nextItem.updatedById = prevItem.updatedById;
              nextItem.updatedByName = prevItem.updatedByName;
              nextItem.updatedAt = prevItem.updatedAt;
            }
          }
        }

        return nextItem;
      })
    : currentOwnerState.contentItems;

  const existingGoalsById = new Map<string, Goal2027>(
    currentOwnerState.goals.map((g) => [g.id, g])
  );
  const mergedGoals = allowed.has("goals")
    ? normalizedIncoming.goals.map((goal) => {
        if (!editorActor) return goal;
        const prevGoal = existingGoalsById.get(goal.id);
        const changed =
          !prevGoal ||
          goalSemanticSignature(prevGoal) !== goalSemanticSignature(goal);
        if (changed) {
          return { ...goal, updatedByName: editorActor.name };
        }
        return {
          ...goal,
          updatedByName: prevGoal.updatedByName,
          updatedAt: prevGoal.updatedAt,
        };
      })
    : currentOwnerState.goals;

  const existingNotesById = new Map<string, NoteItem>(
    currentOwnerState.notes.map((n) => [n.id, n])
  );
  const mergedNotes = allowed.has("notes")
    ? normalizedIncoming.notes.map((note) => {
        if (!editorActor) return note;
        const prevNote = existingNotesById.get(note.id);
        const changed =
          !prevNote ||
          noteSemanticSignature(prevNote) !== noteSemanticSignature(note);
        if (changed) {
          return { ...note, updatedByName: editorActor.name };
        }
        return {
          ...note,
          updatedByName: prevNote.updatedByName,
          updatedAt: prevNote.updatedAt,
        };
      })
    : currentOwnerState.notes;

  return {
    ...currentOwnerState,
    // Profile is strictly owned by the workspace owner
    profile: currentOwnerState.profile,
    taskCategories: allowed.has("week")
      ? normalizedIncoming.taskCategories
      : currentOwnerState.taskCategories,
    tasks: mergedTasks,
    routineBlocks: allowed.has("week")
      ? normalizedIncoming.routineBlocks
      : currentOwnerState.routineBlocks,
    habits: allowed.has("habits")
      ? normalizedIncoming.habits
      : currentOwnerState.habits,
    habitLogs: allowed.has("habits")
      ? normalizedIncoming.habitLogs
      : currentOwnerState.habitLogs,
    goalCategories: allowed.has("goals")
      ? normalizedIncoming.goalCategories
      : currentOwnerState.goalCategories,
    goals: mergedGoals,
    books: allowed.has("reading")
      ? normalizedIncoming.books
      : currentOwnerState.books,
    quotes: allowed.has("reading")
      ? normalizedIncoming.quotes
      : currentOwnerState.quotes,
    notes: mergedNotes,
    contentItems: mergedContent,
  };
}

export function formatDateKeyInTimezone(
  isoTimestamp: string,
  timeZone: string
): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) {
      return `${y}-${m}-${d}`;
    }
  } catch {
    // Fallback to UTC below
  }
  return date.toISOString().slice(0, 10);
}
