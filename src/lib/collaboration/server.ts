import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createEmptyState } from "@/lib/storage/demo-data";
import { migrateState } from "@/lib/storage/local-storage-repo";
import type { AppState } from "@/lib/storage/types";
import {
  isValidShareableModule,
  SHAREABLE_MODULES,
  type ActivityAction,
  type ShareableModuleId,
} from "./types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CONTROL_AND_BIDI_RE =
  /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g;

const VALID_ACTIONS = new Set<ActivityAction>([
  "created",
  "updated",
  "completed",
  "deleted",
  "moved",
  "joined",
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

export interface ResolvedUserDisplay {
  name: string;
  email: string | null;
  hasExplicitName: boolean;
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

  // 1. Primary source: public.user_profiles
  try {
    const { data: profiles } = await admin
      .from("user_profiles")
      .select("user_id, full_name, email")
      .in("user_id", uniqueIds);

    if (Array.isArray(profiles)) {
      for (const row of profiles) {
        const uid = typeof row.user_id === "string" ? row.user_id : "";
        if (!uid) continue;
        if (typeof row.full_name === "string" && !isPlaceholderName(row.full_name)) {
          foundName.set(uid, sanitizeActorName(row.full_name));
        }
        if (typeof row.email === "string" && row.email.trim()) {
          foundEmail.set(uid, row.email.trim().toLowerCase());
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

  // 3. Final fallback from auth.admin.getUserById for any missing name or email
  const missingAuthIds = uniqueIds.filter(
    (id) => !foundName.has(id) || !foundEmail.has(id)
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
          if (!foundName.has(uid)) {
            const meta =
              authUser.user_metadata && typeof authUser.user_metadata === "object"
                ? (authUser.user_metadata as Record<string, unknown>)
                : {};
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
    result.set(uid, { name, email, hasExplicitName: Boolean(explicit) });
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

/**
 * Merges ONLY allowed module slices from incomingState into the owner's latest AppState.
 * Never mutates owner's profile or any non-authorized modules.
 */
export function mergeAllowedWorkspaceState(
  currentOwnerState: AppState,
  incomingRawState: Partial<AppState>,
  allowedModules: ShareableModuleId[]
): AppState {
  const normalizedIncoming = migrateState(incomingRawState);
  const allowed = new Set<ShareableModuleId>(allowedModules);

  const existingGoogleEventIds = new Map<string, string>();
  for (const task of currentOwnerState.tasks) {
    if (task.googleEventId) {
      existingGoogleEventIds.set(task.id, task.googleEventId);
    }
  }

  const mergedTasks = allowed.has("week")
    ? normalizedIncoming.tasks.map((task) => {
        const preservedEventId = existingGoogleEventIds.get(task.id);
        const nextTask = { ...task };
        if (preservedEventId) {
          nextTask.googleEventId = preservedEventId;
        } else {
          delete nextTask.googleEventId;
        }
        return nextTask;
      })
    : currentOwnerState.tasks;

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
    goals: allowed.has("goals")
      ? normalizedIncoming.goals
      : currentOwnerState.goals,
    books: allowed.has("reading")
      ? normalizedIncoming.books
      : currentOwnerState.books,
    quotes: allowed.has("reading")
      ? normalizedIncoming.quotes
      : currentOwnerState.quotes,
    notes: allowed.has("notes")
      ? normalizedIncoming.notes
      : currentOwnerState.notes,
    contentItems: allowed.has("content")
      ? normalizedIncoming.contentItems
      : currentOwnerState.contentItems,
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
