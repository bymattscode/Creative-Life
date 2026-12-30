"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  addDays,
  computeStreaks,
  toDateKey,
  type StreakStats,
} from "@/lib/date-utils";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { trackEvent } from "@/lib/analytics/events";
import {
  clearPushPromptDismissed,
  getBrowserTimezone,
  getCurrentBrowserPushSubscription,
  markPushPromptDismissed,
  unsubscribeBrowserPush,
} from "@/lib/push/client";
import {
  useWorkspaceCollaboration,
  type CreateTeamActionResult,
  type CreateTeamBoardInput,
  type EmptyTeamDecision,
  type EvictionNotice,
  type InviteTeamMemberInput,
  type InviteTeamMemberResult,
  type RemoveTeamMemberResult,
  type TeamActionResult,
  type UpdateTeamBoardPatch,
  type UpdateTeamMemberPatch,
} from "@/hooks/useWorkspaceCollaboration";
import { type TeamRole } from "@/lib/collaboration/roles";
import {
  sanitizePublicAvatarUrl,
  type ActivityLogEntry,
  type ActorSummary,
  type OnlinePeer,
  type PendingInviteForMe,
  type PendingTeamInviteForMe,
  type ShareableModuleId,
  type SharedWorkspaceSummary,
  type TeamWorkspaceSummary,
  type WorkspaceParticipant,
  type WorkspaceShareItem,
} from "@/lib/collaboration/types";
import {
  clearStateForKey,
  createDemoState,
  createEmptyState,
  createInitialStateFromOnboarding,
  DEFAULT_STORAGE_KEY,
  fetchCloudWorkspace,
  getContentPlatforms,
  getUserStorageKey,
  loadStateForKey,
  migrateState,
  saveStateForKey,
  upsertCloudWorkspace,
  type AppState,
  type BookItem,
  type BookQuote,
  type CollaborativeAssignee,
  type ContentItem,
  type ContentStage,
  type Goal2027,
  type GoalCategoryColor,
  type GoalCategoryItem,
  type HabitDefinition,
  type ItemActivityEntry,
  type ItemActivityEntryType,
  type ModuleId,
  type NoteItem,
  type OnboardingPayload,
  type RoutineBlock,
  type SocialPlatform,
  type TaskCategoryItem,
  type TaskChecklistItem,
  type TaskItem,
  type TaskRecurrence,
  type TaskTagColor,
} from "@/lib/storage";

export type SyncStatus = "synced" | "saving" | "offline";

export type GoogleCalendarSyncResult =
  | {
      ok: true;
      created: number;
      updated: number;
      deleted: number;
      syncedAt: string;
    }
  | {
      ok: false;
      error: string;
      disconnected?: boolean;
      busy?: boolean;
    };

function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

const MAX_ITEM_ASSIGNEES = 20;
const MAX_ITEM_ACTIVITY_HISTORY = 100;
const COMMENT_CONTROL_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g;

const CONTENT_STAGE_LABELS: Record<ContentStage, string> = {
  idea: "Ideia",
  script: "Roteiro",
  production: "Produção",
  scheduled: "Agendado",
  posted: "Postado",
};

function sanitizeAssigneesInput(
  raw?: CollaborativeAssignee[]
): CollaborativeAssignee[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const seen = new Set<string>();
  const cleaned: CollaborativeAssignee[] = [];
  for (const item of raw) {
    if (cleaned.length >= MAX_ITEM_ASSIGNEES) break;
    const id = item?.id?.trim().slice(0, 80) ?? "";
    const name = item?.name?.trim().slice(0, 80) ?? "";
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    const avatarUrl = sanitizePublicAvatarUrl(item.avatarUrl) ?? undefined;
    cleaned.push(avatarUrl ? { id, name, avatarUrl } : { id, name });
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function diffAssignees(
  previous?: CollaborativeAssignee[],
  next?: CollaborativeAssignee[]
): { added: CollaborativeAssignee[]; removed: CollaborativeAssignee[] } {
  const prevMap = new Map((previous ?? []).map((a) => [a.id, a]));
  const nextMap = new Map((next ?? []).map((a) => [a.id, a]));

  const added: CollaborativeAssignee[] = [];
  const removed: CollaborativeAssignee[] = [];

  for (const [id, person] of nextMap) {
    if (!prevMap.has(id)) {
      added.push(person);
    }
  }
  for (const [id, person] of prevMap) {
    if (!nextMap.has(id)) {
      removed.push(person);
    }
  }

  return { added, removed };
}

function formatAssigneeNames(list: CollaborativeAssignee[]): string {
  return list.map((a) => a.name).join(", ");
}

function prependActivityHistory(
  existing: ItemActivityEntry[] | undefined,
  additions: ItemActivityEntry[]
): ItemActivityEntry[] | undefined {
  if (additions.length === 0) return existing;
  return [...additions, ...(existing ?? [])].slice(
    0,
    MAX_ITEM_ACTIVITY_HISTORY
  );
}

function sanitizeCommentText(raw: string): string {
  return raw.replace(COMMENT_CONTROL_RE, "").trim().slice(0, 500);
}

export interface CreativeLifeContextValue {
  state: AppState;
  isHydrated: boolean;
  isSandbox: boolean;
  resetSandbox: () => void;
  onRequestSignUp?: () => void;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  retryCloudSync: () => Promise<void>;
  todayKey: string;
  currentDate: Date | null;
  activeModule: ModuleId;
  setActiveModule: (module: ModuleId) => void;
  allowedModules: ModuleId[];
  currentActorName: string;
  activeTeams: TeamWorkspaceSummary[];
  archivedTeams: TeamWorkspaceSummary[];
  pendingTeamInvites: PendingTeamInviteForMe[];
  teamsMigrationRequired: boolean;
  teamsLoaded: boolean;
  refreshTeams: () => Promise<void>;
  activeTeamId: string | null;
  activeTeam: TeamWorkspaceSummary | null;
  switchTeam: (teamId: string | null) => void;
  isViewingTeam: boolean;
  isTeamArchived: boolean;
  activeTeamRole: TeamRole;
  hasAnyTeams: boolean;
  evictionNotice: EvictionNotice | null;
  clearEvictionNotice: () => void;
  emptyTeamDecision: EmptyTeamDecision | null;
  clearEmptyTeamDecision: () => void;
  createTeamBoard: (
    input: CreateTeamBoardInput
  ) => Promise<CreateTeamActionResult>;
  updateTeamBoard: (
    teamId: string,
    patch: UpdateTeamBoardPatch
  ) => Promise<TeamActionResult>;
  deleteTeamBoard: (teamId: string) => Promise<TeamActionResult>;
  inviteTeamMember: (
    teamId: string,
    input: InviteTeamMemberInput
  ) => Promise<InviteTeamMemberResult>;
  updateTeamMember: (
    teamId: string,
    memberId: string,
    patch: UpdateTeamMemberPatch
  ) => Promise<TeamActionResult>;
  removeTeamMember: (
    teamId: string,
    memberId: string
  ) => Promise<RemoveTeamMemberResult>;
  transferTeamOwnership: (
    teamId: string,
    targetUserId: string
  ) => Promise<TeamActionResult>;
  myShares: WorkspaceShareItem[];
  sharedWithMe: SharedWorkspaceSummary[];
  pendingInvitesForMe: PendingInviteForMe[];
  sharesLoaded: boolean;
  refreshShares: () => Promise<void>;
  activeWorkspaceOwnerId: string | null;
  switchWorkspace: (ownerId: string | null) => void;
  activeSharedWorkspace: SharedWorkspaceSummary | null;
  isViewingSharedWorkspace: boolean;
  activeShareRole: "owner" | "editor" | "viewer";
  isReadOnly: boolean;
  hasSharedSpaces: boolean;
  hasCollaborators: boolean;
  isCollaborativeSpace: boolean;
  getParticipantsForModule: (
    moduleId: ShareableModuleId
  ) => WorkspaceParticipant[];
  onlinePeers: OnlinePeer[];
  activityEntries: ActivityLogEntry[];
  actorDailyCounts: Record<string, Record<string, number>>;
  activityActors: ActorSummary[];
  isActivityLoading: boolean;
  refreshActivity: () => Promise<void>;
  isShareModalOpen: boolean;
  setIsShareModalOpen: (open: boolean) => void;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (open: boolean) => void;
  isAccountModalOpen: boolean;
  setIsAccountModalOpen: (open: boolean) => void;
  isNotificationsModalOpen: boolean;
  isNotificationsAutoPrompt: boolean;
  openNotificationsModal: (options?: { autoPrompt?: boolean }) => void;
  closeNotificationsModal: (options?: { recordDismiss?: boolean }) => void;
  isTutorialOpen: boolean;
  setIsTutorialOpen: (open: boolean) => void;
  hasSeenTutorial: boolean;
  markTutorialSeen: () => void;
  pushActiveOnDevice: boolean;
  setPushActiveOnDevice: (active: boolean) => void;
  pushPromptResetSeq: number;
  googleCalendarSyncEnabled: boolean;
  setGoogleCalendarSyncEnabled: (enabled: boolean) => void;
  applyGoogleEventIds: (taskEventIds: Record<string, string | null>) => void;
  flushCloudWorkspaceNow: () => Promise<boolean>;
  syncGoogleCalendarNow: () => Promise<GoogleCalendarSyncResult>;
  streakStats: StreakStats;
  activeWaterHabit: HabitDefinition | null;

  // Onboarding & Profile
  completeOnboarding: (payload: OnboardingPayload) => void;
  updateProfile: (patch: {
    name?: string;
    waterGoalMl?: number;
    yearlyBooksGoal?: number;
    enabledModules?: ModuleId[];
  }) => void;
  toggleModule: (moduleId: ModuleId) => void;

  // Tasks & Categories
  addTask: (input: {
    title: string;
    dateKey: string;
    time?: string;
    category?: string;
    description?: string;
    startDate?: string;
    checklist?: TaskChecklistItem[];
    recurrence?: TaskRecurrence;
    assignees?: CollaborativeAssignee[];
  }) => void;
  updateTask: (
    taskId: string,
    patch: Partial<Omit<TaskItem, "id" | "createdAt">>
  ) => void;
  toggleTask: (taskId: string, dateKey?: string) => void;
  addTaskComment: (taskId: string, text: string) => void;
  deleteTask: (taskId: string) => void;
  rolloverPendingTasksToTomorrow: (fromDateKey?: string) => number;
  addTaskCategory: (input: { name: string; color: TaskTagColor }) => TaskCategoryItem;
  updateTaskCategory: (
    id: string,
    patch: Partial<Omit<TaskCategoryItem, "id">>
  ) => void;
  deleteTaskCategory: (id: string) => void;

  // Routine blocks
  addRoutineBlock: (block: Omit<RoutineBlock, "id" | "completedDates">) => void;
  updateRoutineBlock: (
    id: string,
    patch: Partial<Omit<RoutineBlock, "id">>
  ) => void;
  deleteRoutineBlock: (id: string) => void;
  toggleRoutineBlockForDate: (id: string, dateKey: string) => void;

  // Habits & Water
  addHabit: (habit: Omit<HabitDefinition, "id">) => void;
  updateHabit: (
    id: string,
    patch: Partial<Omit<HabitDefinition, "id">>
  ) => void;
  toggleHabitHidden: (id: string) => void;
  deleteHabit: (id: string) => void;
  toggleBooleanHabit: (habitId: string, dateKey: string) => void;
  setHabitValue: (habitId: string, dateKey: string, value: number) => void;
  addHabitValue: (habitId: string, dateKey: string, delta: number) => void;
  getWaterTodayMl: (dateKey?: string) => number;
  addWaterMl: (deltaMl: number, dateKey?: string) => void;

  // Goals & Categories
  addGoalCategory: (
    name: string,
    color: GoalCategoryColor
  ) => GoalCategoryItem | null;
  updateGoalCategory: (
    id: string,
    patch: { name?: string; color?: GoalCategoryColor }
  ) => void;
  deleteGoalCategory: (id: string) => void;
  addGoal: (goal: Omit<Goal2027, "id" | "createdAt">) => void;
  updateGoal: (
    id: string,
    patch: Partial<Omit<Goal2027, "id" | "createdAt">>
  ) => void;
  deleteGoal: (id: string) => void;
  toggleGoalMilestone: (goalId: string, milestoneId: string) => void;

  // Books & Quotes
  addBook: (book: Omit<BookItem, "id">) => void;
  updateBook: (id: string, patch: Partial<Omit<BookItem, "id">>) => void;
  deleteBook: (id: string) => void;
  addQuote: (quote: Omit<BookQuote, "id" | "createdAt">) => void;
  deleteQuote: (id: string) => void;

  // Notes
  addNote: (
    initial?: Partial<Omit<NoteItem, "id" | "createdAt" | "updatedAt">>
  ) => NoteItem;
  updateNote: (
    id: string,
    patch: Partial<Omit<NoteItem, "id" | "createdAt">>
  ) => void;
  togglePinNote: (id: string) => void;
  deleteNote: (id: string) => void;

  // Content (Social Media Studio)
  addContentItem: (
    item: Omit<ContentItem, "id" | "createdAt" | "platform"> & {
      platform?: SocialPlatform;
    }
  ) => void;
  updateContentItem: (
    id: string,
    patch: Partial<Omit<ContentItem, "id" | "createdAt">>
  ) => void;
  moveContentStage: (id: string, stage: ContentStage) => void;
  reorderContentItem: (
    draggedId: string,
    targetStage: ContentStage,
    beforeItemId?: string | null
  ) => void;
  addContentComment: (itemId: string, text: string) => void;
  deleteContentItem: (id: string) => void;

  // Account data actions
  importBackupState: (
    imported: AppState
  ) => Promise<{ ok: boolean; error?: string }>;
  resetAccount: () => Promise<void>;
}

const CreativeLifeContext = createContext<CreativeLifeContextValue | null>(null);

const VALID_URL_MODULES = new Set<ModuleId>([
  "overview",
  "week",
  "habits",
  "goals",
  "reading",
  "notes",
  "content",
]);

function readModuleFromUrl(): ModuleId | null {
  if (typeof window === "undefined") return null;
  try {
    const param = new URLSearchParams(window.location.search)
      .get("module")
      ?.trim() as ModuleId | undefined;
    if (param && VALID_URL_MODULES.has(param)) {
      return param;
    }
  } catch {
    // Ignore malformed query
  }
  return null;
}

const ALL_MODULES_ORDERED: ModuleId[] = [
  "overview",
  "week",
  "habits",
  "goals",
  "reading",
  "notes",
  "content",
];

function computeAllowedModules(allowedModulesKey: string): ModuleId[] {
  const allowedSet = new Set<string>(
    allowedModulesKey.split(",").filter(Boolean)
  );
  const filtered = ALL_MODULES_ORDERED.filter((id) => allowedSet.has(id));
  return filtered.length > 0 ? filtered : ["overview"];
}

// Deterministic UTC placeholder state used strictly before client mount
const SSR_FALLBACK_STATE: AppState = createEmptyState(
  new Date(Date.UTC(2026, 0, 1, 12, 0, 0))
);

export function CreativeLifeProvider({
  children,
  sandboxMode = false,
  onRequestSignUp,
}: {
  children: React.ReactNode;
  sandboxMode?: boolean;
  onRequestSignUp?: () => void;
}) {
  const auth = useAuth();
  const isSupabaseEnabled = sandboxMode ? false : auth.isSupabaseEnabled;
  const isAuthLoading = sandboxMode ? false : auth.isAuthLoading;
  const authDisplayName = sandboxMode ? null : auth.authDisplayName;
  const authEmail = sandboxMode ? null : auth.authEmail;
  const authAvatarUrl = sandboxMode ? null : auth.authAvatarUrl;
  const userId = sandboxMode ? null : (auth.user?.id ?? null);

  const [state, setState] = useState<AppState>(SSR_FALLBACK_STATE);
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isSupabaseEnabled ? "synced" : "offline"
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [currentDate, setCurrentDate] = useState<Date | null>(null);
  const [todayKey, setTodayKey] = useState<string>("2026-01-01");
  const [activeModuleState, setActiveModuleState] =
    useState<ModuleId>("overview");
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [isNotificationsModalOpen, setIsNotificationsModalOpen] =
    useState(false);
  const [isNotificationsAutoPrompt, setIsNotificationsAutoPrompt] =
    useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [tutorialSeenVersion, setTutorialSeenVersion] = useState(0);
  const [pushActiveOnDevice, setPushActiveOnDevice] = useState(false);
  const [pushPromptResetSeq, setPushPromptResetSeq] = useState(0);
  const [googleCalendarSyncEnabled, setGoogleCalendarSyncEnabled] =
    useState(false);

  const userMutationSeqRef = useRef(0);
  const lastPersistedSeqRef = useRef(0);
  const isDirtyRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const latestStateRef = useRef<AppState>(state);
  const lastCloudUpdatedAtRef = useRef<string | null>(null);
  const lastLocalFlushAtRef = useRef(0);
  const lastRemotePullAtRef = useRef(0);
  const activeUserIdRef = useRef<string | null>(userId);
  const syncRequestIdRef = useRef(0);
  const remotePullTimerRef = useRef<number | null>(null);
  const activeTeamIdRef = useRef<string | null>(null);
  const isReadOnlyRef = useRef(false);
  const broadcastUpdatedRef = useRef<(teamId: string) => void>(() => {});
  const handleTeamAccessRevokedRef = useRef<
    (teamId: string, teamName?: string) => void
  >(() => {});

  const handleRemoteTeamUpdate = useCallback(
    (remoteTeamId: string) => {
      if (
        sandboxMode ||
        !isSupabaseEnabled ||
        !userId ||
        isDirtyRef.current ||
        debounceTimerRef.current !== null
      ) {
        return;
      }

      if (Date.now() - lastLocalFlushAtRef.current < 1500) {
        return;
      }

      if (remotePullTimerRef.current !== null) {
        window.clearTimeout(remotePullTimerRef.current);
      }

      const elapsedSinceLastPull = Date.now() - lastRemotePullAtRef.current;
      const delayMs =
        elapsedSinceLastPull < 2500
          ? Math.max(320, 2500 - elapsedSinceLastPull)
          : 320;

      remotePullTimerRef.current = window.setTimeout(() => {
        remotePullTimerRef.current = null;
        if (
          isDirtyRef.current ||
          debounceTimerRef.current !== null ||
          activeUserIdRef.current !== userId
        ) {
          return;
        }
        lastRemotePullAtRef.current = Date.now();

        const currentTeamId = activeTeamIdRef.current;
        const seq = syncRequestIdRef.current;

        if (!currentTeamId || currentTeamId !== remoteTeamId || !supabase) {
          return;
        }

        void supabase.auth.getSession().then(async ({ data }) => {
          const token = data.session?.access_token;
          if (!token || syncRequestIdRef.current !== seq) return;
          try {
            const res = await fetch(
              `/api/teams/${encodeURIComponent(currentTeamId)}/workspace`,
              {
                method: "GET",
                headers: { Authorization: `Bearer ${token}` },
                cache: "no-store",
              }
            );
            if (syncRequestIdRef.current !== seq) return;
            if (res.status === 403 || res.status === 404) {
              handleTeamAccessRevokedRef.current(currentTeamId);
              return;
            }
            if (!res.ok) return;
            const payload = (await res.json().catch(() => null)) as {
              ok?: boolean;
              state?: unknown;
              updatedAt?: string | null;
            } | null;
            if (!payload?.ok || !payload.state) return;
            if (
              isDirtyRef.current ||
              debounceTimerRef.current !== null ||
              activeTeamIdRef.current !== currentTeamId
            ) {
              return;
            }
            const migrated = migrateState(payload.state);
            lastPersistedSeqRef.current = userMutationSeqRef.current;
            if (payload.updatedAt) {
              lastCloudUpdatedAtRef.current = payload.updatedAt;
              setLastSyncedAt(payload.updatedAt);
            }
            setState(migrated);
            setSyncStatus("synced");
          } catch {
            // Ignore transient pull error
          }
        });
      }, delayMs);
    },
    [sandboxMode, isSupabaseEnabled, userId]
  );

  useEffect(() => {
    return () => {
      if (remotePullTimerRef.current !== null) {
        window.clearTimeout(remotePullTimerRef.current);
      }
    };
  }, []);

  const authActorName = useMemo(() => {
    return authDisplayName?.trim() || authEmail?.split("@")[0]?.trim() || null;
  }, [authDisplayName, authEmail]);

  const collaboration = useWorkspaceCollaboration({
    sandboxMode,
    isSupabaseEnabled,
    userId,
    profileName: state.profile.name,
    authActorName,
    authAvatarUrl,
    activeModule: activeModuleState,
    onRemoteTeamUpdate: handleRemoteTeamUpdate,
  });

  const {
    resolvedActorName,
    activeTeams,
    archivedTeams,
    pendingTeamInvites,
    teamsMigrationRequired,
    teamsLoaded,
    refreshTeams,
    activeTeamId,
    activeTeam,
    switchTeam,
    isViewingTeam,
    isTeamArchived,
    activeTeamRole,
    isReadOnly,
    hasAnyTeams,
    isCollaborativeSpace,
    evictionNotice,
    clearEvictionNotice,
    emptyTeamDecision,
    clearEmptyTeamDecision,
    handleTeamAccessRevoked,
    getParticipantsForModule,
    onlinePeers,
    activityEntries,
    actorDailyCounts,
    activityActors,
    isActivityLoading,
    refreshActivity,
    logActivity,
    broadcastTeamUpdated,
    createTeamBoard,
    updateTeamBoard,
    deleteTeamBoard,
    inviteTeamMember,
    updateTeamMember,
    removeTeamMember,
    transferTeamOwnership,
    myShares,
    sharedWithMe,
    pendingInvitesForMe,
    sharesLoaded,
    refreshShares,
    activeWorkspaceOwnerId,
    switchWorkspace,
    activeSharedWorkspace,
    isViewingSharedWorkspace,
    activeShareRole,
    hasSharedSpaces,
    hasCollaborators,
  } = collaboration;

  const activeTeamRef = useRef<TeamWorkspaceSummary | null>(null);
  const authDisplayNameRef = useRef<string | null>(authDisplayName);

  useEffect(() => {
    activeTeamRef.current = activeTeam;
    activeTeamIdRef.current = activeTeam?.id ?? null;
  }, [activeTeam]);

  useEffect(() => {
    authDisplayNameRef.current = authDisplayName;
  }, [authDisplayName]);

  useEffect(() => {
    isReadOnlyRef.current = isReadOnly;
  }, [isReadOnly]);

  useEffect(() => {
    broadcastUpdatedRef.current = broadcastTeamUpdated;
  }, [broadcastTeamUpdated]);

  useEffect(() => {
    handleTeamAccessRevokedRef.current = handleTeamAccessRevoked;
  }, [handleTeamAccessRevoked]);

  const teamModulesSignature = activeTeam
    ? activeTeam.myAllowedModules.join(",")
    : "";

  const targetHydrationKey = sandboxMode
    ? "sandbox"
    : isSupabaseEnabled
      ? isAuthLoading
        ? null
        : !userId
          ? "signed-out"
          : activeTeam
            ? `team:${activeTeam.id}:${activeTeam.status}:${activeTeam.myRole}:${teamModulesSignature}`
            : userId
      : "local";

  const openNotificationsModal = useCallback(
    (options?: { autoPrompt?: boolean }) => {
      setIsNotificationsAutoPrompt(Boolean(options?.autoPrompt));
      setIsNotificationsModalOpen(true);
    },
    []
  );

  const closeNotificationsModal = useCallback(
    (options?: { recordDismiss?: boolean }) => {
      if (options?.recordDismiss) {
        markPushPromptDismissed();
      }
      setIsNotificationsModalOpen(false);
      setIsNotificationsAutoPrompt(false);
    },
    []
  );

  const isHydrated =
    targetHydrationKey !== null && hydratedKey === targetHydrationKey;

  const hasSeenTutorial = useMemo(() => {
    void tutorialSeenVersion;
    if (sandboxMode || !isHydrated || typeof window === "undefined") {
      return true;
    }
    const key = `cl_tutorial_seen:${userId || "local"}`;
    try {
      return window.localStorage.getItem(key) === "1";
    } catch {
      return true;
    }
  }, [sandboxMode, isHydrated, userId, tutorialSeenVersion]);

  const markTutorialSeen = useCallback(() => {
    if (sandboxMode || typeof window === "undefined") return;
    const key = `cl_tutorial_seen:${userId || "local"}`;
    try {
      window.localStorage.setItem(key, "1");
    } catch {
      // Ignore storage restrictions
    }
    setTutorialSeenVersion((v) => v + 1);
  }, [sandboxMode, userId]);

  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  useEffect(() => {
    activeUserIdRef.current = userId;
  }, [userId]);

  const cancelPendingCloudSync = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const flushCloudSync = useCallback(
    async (
      targetUserId: string,
      snapshot: AppState,
      teamId?: string | null
    ): Promise<boolean> => {
      if (sandboxMode || !isSupabaseEnabled || !targetUserId) return false;
      if (teamId && isReadOnlyRef.current) return false;

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        isDirtyRef.current = true;
        setSyncStatus("offline");
        return false;
      }

      const requestId = ++syncRequestIdRef.current;
      setSyncStatus("saving");

      if (teamId) {
        if (!supabase) {
          isDirtyRef.current = true;
          setSyncStatus("offline");
          return false;
        }
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (
            !session?.access_token ||
            activeUserIdRef.current !== targetUserId ||
            activeTeamIdRef.current !== teamId ||
            syncRequestIdRef.current !== requestId
          ) {
            return false;
          }

          const res = await fetch(
            `/api/teams/${encodeURIComponent(teamId)}/workspace`,
            {
              method: "PUT",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({ state: snapshot }),
            }
          );

          if (
            activeUserIdRef.current !== targetUserId ||
            activeTeamIdRef.current !== teamId ||
            syncRequestIdRef.current !== requestId
          ) {
            return false;
          }

          if (res.status === 403 || res.status === 404) {
            isDirtyRef.current = false;
            handleTeamAccessRevokedRef.current(teamId);
            return false;
          }

          const payload = (await res.json().catch(() => null)) as {
            ok?: boolean;
            updatedAt?: string | null;
          } | null;

          if (!res.ok || !payload?.ok) {
            isDirtyRef.current = true;
            setSyncStatus("offline");
            return false;
          }

          isDirtyRef.current = false;
          lastLocalFlushAtRef.current = Date.now();
          if (payload.updatedAt) {
            lastCloudUpdatedAtRef.current = payload.updatedAt;
            setLastSyncedAt(payload.updatedAt);
          }
          setSyncStatus("synced");
          broadcastUpdatedRef.current(teamId);
          return true;
        } catch {
          isDirtyRef.current = true;
          setSyncStatus("offline");
          return false;
        }
      }

      // Personal Meu Espaco: strictly isolated in public.user_workspace
      const result = await upsertCloudWorkspace(targetUserId, snapshot);

      if (
        activeUserIdRef.current !== targetUserId ||
        activeTeamIdRef.current !== null ||
        syncRequestIdRef.current !== requestId
      ) {
        return false;
      }

      if (result.error) {
        isDirtyRef.current = true;
        setSyncStatus("offline");
        return false;
      }

      isDirtyRef.current = false;
      lastLocalFlushAtRef.current = Date.now();
      lastCloudUpdatedAtRef.current = result.updatedAt;
      setLastSyncedAt(result.updatedAt);
      setSyncStatus("synced");
      return true;
    },
    [isSupabaseEnabled, sandboxMode]
  );

  const flushCloudWorkspaceNow = useCallback(async (): Promise<boolean> => {
    if (sandboxMode || !isSupabaseEnabled || !userId) return false;
    cancelPendingCloudSync();
    return flushCloudSync(
      userId,
      latestStateRef.current,
      activeTeamIdRef.current
    );
  }, [
    sandboxMode,
    isSupabaseEnabled,
    userId,
    cancelPendingCloudSync,
    flushCloudSync,
  ]);

  const applyGoogleEventIds = useCallback(
    (taskEventIds: Record<string, string | null>) => {
      if (sandboxMode || !taskEventIds) return;
      const entries = Object.keys(taskEventIds);
      if (entries.length === 0) return;

      // Never touch userMutationSeqRef/lastPersistedSeqRef so pending user edits are preserved
      setState((prev) => {
        let changed = false;
        const nextTasks = prev.tasks.map((task) => {
          if (!Object.prototype.hasOwnProperty.call(taskEventIds, task.id)) {
            return task;
          }
          const rawValue = taskEventIds[task.id];
          const normalized =
            typeof rawValue === "string" && rawValue.trim()
              ? rawValue.trim()
              : undefined;
          if (task.googleEventId === normalized) {
            return task;
          }
          changed = true;
          return {
            ...task,
            googleEventId: normalized,
          };
        });

        if (!changed) return prev;
        const nextState: AppState = {
          ...prev,
          tasks: nextTasks,
        };
        if (activeUserIdRef.current) {
          saveStateForKey(nextState, getUserStorageKey(activeUserIdRef.current));
        }
        return nextState;
      });
    },
    [sandboxMode]
  );

  // Hydrate workspace from sandbox demo, Supabase (with local cache fallback/migration), or localStorage
  useEffect(() => {
    if (targetHydrationKey === null) return;

    let cancelled = false;
    cancelPendingCloudSync();
    syncRequestIdRef.current += 1;

    async function hydrate() {
      const requestedModule = !sandboxMode ? readModuleFromUrl() : null;
      const applyRequestedModule = (targetState: AppState) => {
        if (
          requestedModule &&
          (requestedModule === "overview" ||
            targetState.profile.enabledModules.includes(requestedModule))
        ) {
          setActiveModuleState(requestedModule);
        }
      };

      if (sandboxMode || targetHydrationKey === "sandbox") {
        await Promise.resolve();
        if (cancelled) return;
        const now = new Date();
        lastPersistedSeqRef.current = userMutationSeqRef.current;
        isDirtyRef.current = false;
        lastCloudUpdatedAtRef.current = null;
        setCurrentDate(now);
        setTodayKey(toDateKey(now));
        setState(createDemoState(now));
        setSyncStatus("offline");
        setLastSyncedAt(null);
        setActiveModuleState("overview");
        setIsSettingsOpen(false);
        setIsAccountModalOpen(false);
        setIsNotificationsModalOpen(false);
        setIsNotificationsAutoPrompt(false);
        setHydratedKey("sandbox");
        return;
      }

      if (targetHydrationKey === "signed-out") {
        await Promise.resolve();
        if (cancelled) return;
        const now = new Date();
        lastPersistedSeqRef.current = userMutationSeqRef.current;
        isDirtyRef.current = false;
        lastCloudUpdatedAtRef.current = null;
        setCurrentDate(now);
        setTodayKey(toDateKey(now));
        setState(createEmptyState(now));
        setSyncStatus("synced");
        setLastSyncedAt(null);
        setActiveModuleState("overview");
        setIsShareModalOpen(false);
        setIsSettingsOpen(false);
        setIsAccountModalOpen(false);
        setIsNotificationsModalOpen(false);
        setIsNotificationsAutoPrompt(false);
        setIsTutorialOpen(false);
        setPushActiveOnDevice(false);
        setGoogleCalendarSyncEnabled(false);
        setHydratedKey(targetHydrationKey);
        return;
      }

      const currentTeam = activeTeamRef.current;
      if (currentTeam && isSupabaseEnabled && userId && supabase) {
        const now = new Date();
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (cancelled) return;
          const token = session?.access_token;
          if (!token) {
            setCurrentDate(now);
            setTodayKey(toDateKey(now));
            setState(createEmptyState(now));
            setSyncStatus("offline");
            setHydratedKey(targetHydrationKey);
            return;
          }

          const res = await fetch(
            `/api/teams/${encodeURIComponent(currentTeam.id)}/workspace`,
            {
              method: "GET",
              headers: { Authorization: `Bearer ${token}` },
              cache: "no-store",
            }
          );
          if (cancelled) return;

          if (!res.ok) {
            if (res.status === 403 || res.status === 404) {
              handleTeamAccessRevokedRef.current(
                currentTeam.id,
                currentTeam.name
              );
            }
            setCurrentDate(now);
            setTodayKey(toDateKey(now));
            setState(createEmptyState(now));
            setSyncStatus("offline");
            setHydratedKey(targetHydrationKey);
            return;
          }

          const payload = (await res.json().catch(() => null)) as {
            ok?: boolean;
            state?: unknown;
            updatedAt?: string | null;
          } | null;
          if (cancelled) return;

          const resolvedTeamState = payload?.state
            ? migrateState(payload.state)
            : createEmptyState(now);

          lastPersistedSeqRef.current = userMutationSeqRef.current;
          isDirtyRef.current = false;
          lastCloudUpdatedAtRef.current = payload?.updatedAt ?? null;
          setCurrentDate(now);
          setTodayKey(toDateKey(now));
          setState(resolvedTeamState);
          setActiveModuleState((prevMod) =>
            currentTeam.myAllowedModules.includes(
              prevMod as (typeof currentTeam.myAllowedModules)[number]
            )
              ? prevMod
              : (currentTeam.myAllowedModules[0] ?? "week")
          );
          setSyncStatus("synced");
          setLastSyncedAt(payload?.updatedAt ?? null);
          setHydratedKey(targetHydrationKey);
          return;
        } catch {
          if (cancelled) return;
          setCurrentDate(now);
          setTodayKey(toDateKey(now));
          setState(createEmptyState(now));
          setSyncStatus("offline");
          setHydratedKey(targetHydrationKey);
          return;
        }
      }

      if (targetHydrationKey === "local" || !isSupabaseEnabled || !userId) {
        await Promise.resolve();
        if (cancelled) return;
        const now = new Date();
        const loaded = loadStateForKey(DEFAULT_STORAGE_KEY);
        const resolvedLocal = loaded ?? createEmptyState(now);
        lastPersistedSeqRef.current = userMutationSeqRef.current;
        isDirtyRef.current = false;
        lastCloudUpdatedAtRef.current = null;
        setCurrentDate(now);
        setTodayKey(toDateKey(now));
        setState(resolvedLocal);
        applyRequestedModule(resolvedLocal);
        setSyncStatus("offline");
        setLastSyncedAt(null);
        setHydratedKey(targetHydrationKey);
        return;
      }

      const now = new Date();
      const userCacheKey = getUserStorageKey(userId);
      const cloud = await fetchCloudWorkspace(userId);
      if (cancelled) return;

      if (!cloud.error && cloud.state) {
        saveStateForKey(cloud.state, userCacheKey);
        lastPersistedSeqRef.current = userMutationSeqRef.current;
        isDirtyRef.current = false;
        lastCloudUpdatedAtRef.current = cloud.updatedAt;
        setCurrentDate(now);
        setTodayKey(toDateKey(now));
        setState(cloud.state);
        applyRequestedModule(cloud.state);
        setSyncStatus("synced");
        setLastSyncedAt(cloud.updatedAt);
        setHydratedKey(targetHydrationKey);
        return;
      }

      if (!cloud.error && !cloud.state) {
        const userLocal = loadStateForKey(userCacheKey);
        const legacyLocal = loadStateForKey(DEFAULT_STORAGE_KEY);
        const usedLegacySeed =
          !userLocal && Boolean(legacyLocal?.profile.onboardingCompleted);
        const seedFromLocal =
          userLocal ?? (usedLegacySeed ? legacyLocal : null);

        if (seedFromLocal) {
          saveStateForKey(seedFromLocal, userCacheKey);
          if (usedLegacySeed) {
            clearStateForKey(DEFAULT_STORAGE_KEY);
          }
          lastPersistedSeqRef.current = userMutationSeqRef.current;
          setCurrentDate(now);
          setTodayKey(toDateKey(now));
          setState(seedFromLocal);
          applyRequestedModule(seedFromLocal);

          const migrated = await upsertCloudWorkspace(userId, seedFromLocal);
          if (cancelled) return;

          if (migrated.error) {
            isDirtyRef.current = true;
            setSyncStatus("offline");
            setLastSyncedAt(null);
          } else {
            isDirtyRef.current = false;
            lastCloudUpdatedAtRef.current = migrated.updatedAt;
            setSyncStatus("synced");
            setLastSyncedAt(migrated.updatedAt);
          }
          setHydratedKey(targetHydrationKey);
          return;
        }

        const fresh = createEmptyState(now);
        if (authDisplayNameRef.current) {
          fresh.profile.name = authDisplayNameRef.current;
        }
        lastPersistedSeqRef.current = userMutationSeqRef.current;
        isDirtyRef.current = false;
        lastCloudUpdatedAtRef.current = null;
        setCurrentDate(now);
        setTodayKey(toDateKey(now));
        setState(fresh);
        setSyncStatus("synced");
        setLastSyncedAt(null);
        setHydratedKey(targetHydrationKey);
        return;
      }

      // Network or server error while loading cloud: fallback to local user cache
      const cached = loadStateForKey(userCacheKey);
      const fallbackState = cached ?? createEmptyState(now);
      if (!cached && authDisplayNameRef.current) {
        fallbackState.profile.name = authDisplayNameRef.current;
      }
      lastPersistedSeqRef.current = userMutationSeqRef.current;
      isDirtyRef.current = false;
      setCurrentDate(now);
      setTodayKey(toDateKey(now));
      setState(fallbackState);
      setSyncStatus("offline");
      setHydratedKey(targetHydrationKey);
    }

    void hydrate();

    return () => {
      cancelled = true;
      cancelPendingCloudSync();
    };
  }, [
    sandboxMode,
    targetHydrationKey,
    isSupabaseEnabled,
    userId,
    cancelPendingCloudSync,
  ]);

  // Persist immediately to localStorage (Meu Espaco only) + debounced cloud upsert
  useEffect(() => {
    if (sandboxMode) return;
    if (!isHydrated || userMutationSeqRef.current <= lastPersistedSeqRef.current) {
      return;
    }
    if (isSupabaseEnabled && !userId) return;
    if (isReadOnly) return;

    lastPersistedSeqRef.current = userMutationSeqRef.current;

    const currentTeamId = activeTeam?.id ?? null;

    // Never overwrite personal localStorage with a Team Workspace snapshot
    if (!currentTeamId) {
      const storageKey = userId
        ? getUserStorageKey(userId)
        : DEFAULT_STORAGE_KEY;
      saveStateForKey(state, storageKey);
    }

    if (!isSupabaseEnabled || !userId) return;

    isDirtyRef.current = true;
    cancelPendingCloudSync();

    const debounceMs = currentTeamId ? 600 : 800;
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void flushCloudSync(userId, latestStateRef.current, currentTeamId);
    }, debounceMs);
  }, [
    sandboxMode,
    state,
    isHydrated,
    isSupabaseEnabled,
    userId,
    isReadOnly,
    activeTeam?.id,
    cancelPendingCloudSync,
    flushCloudSync,
  ]);

  // Dedicated unmount-only cleanup so non-mutating re-renders never cancel a pending cloud save
  useEffect(() => {
    return () => {
      cancelPendingCloudSync();
    };
  }, [cancelPendingCloudSync]);

  // Automatic retry on network reconnection
  useEffect(() => {
    if (sandboxMode || !isHydrated || !isSupabaseEnabled || !userId) return;

    const handleOffline = () => {
      setSyncStatus("offline");
    };

    const handleOnline = () => {
      if (isDirtyRef.current && !isReadOnlyRef.current) {
        cancelPendingCloudSync();
        void flushCloudSync(
          userId,
          latestStateRef.current,
          activeTeamIdRef.current
        );
      } else {
        setSyncStatus("synced");
      }
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [
    sandboxMode,
    isHydrated,
    isSupabaseEnabled,
    userId,
    cancelPendingCloudSync,
    flushCloudSync,
  ]);

  // Clock tick + cross-device sync on tab visibility return
  useEffect(() => {
    if (!isHydrated) return;

    const syncClock = () => {
      const now = new Date();
      const nextKey = toDateKey(now);
      setTodayKey((prev) => (prev === nextKey ? prev : nextKey));
      setCurrentDate((prev) => {
        if (
          prev &&
          toDateKey(prev) === nextKey &&
          prev.getHours() === now.getHours()
        ) {
          return prev;
        }
        return now;
      });
    };

    const handleVisibility = () => {
      if (document.visibilityState !== "visible") return;
      syncClock();

      if (
        sandboxMode ||
        !isSupabaseEnabled ||
        !userId ||
        isDirtyRef.current ||
        debounceTimerRef.current !== null
      ) {
        return;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setSyncStatus("offline");
        return;
      }

      const mutationSeq = syncRequestIdRef.current;
      const currentTeamId = activeTeamIdRef.current;

      if (currentTeamId) {
        if (!supabase) return;
        void supabase.auth.getSession().then(async ({ data }) => {
          const token = data.session?.access_token;
          if (!token || syncRequestIdRef.current !== mutationSeq) return;
          try {
            const res = await fetch(
              `/api/teams/${encodeURIComponent(currentTeamId)}/workspace`,
              {
                method: "GET",
                headers: { Authorization: `Bearer ${token}` },
                cache: "no-store",
              }
            );
            if (syncRequestIdRef.current !== mutationSeq) return;
            if (res.status === 403 || res.status === 404) {
              handleTeamAccessRevokedRef.current(currentTeamId);
              return;
            }
            if (
              !res.ok ||
              activeTeamIdRef.current !== currentTeamId ||
              isDirtyRef.current ||
              debounceTimerRef.current !== null
            ) {
              return;
            }
            const payload = (await res.json().catch(() => null)) as {
              ok?: boolean;
              state?: unknown;
              updatedAt?: string | null;
            } | null;
            if (!payload?.ok || !payload.state) return;
            if (
              payload.updatedAt &&
              lastCloudUpdatedAtRef.current &&
              payload.updatedAt <= lastCloudUpdatedAtRef.current
            ) {
              return;
            }
            lastPersistedSeqRef.current = userMutationSeqRef.current;
            if (payload.updatedAt) {
              lastCloudUpdatedAtRef.current = payload.updatedAt;
              setLastSyncedAt(payload.updatedAt);
            }
            setState(migrateState(payload.state));
            setSyncStatus("synced");
          } catch {
            setSyncStatus("offline");
          }
        });
        return;
      }

      void fetchCloudWorkspace(userId).then((cloud) => {
        if (
          syncRequestIdRef.current !== mutationSeq ||
          activeUserIdRef.current !== userId ||
          activeTeamIdRef.current !== null ||
          isDirtyRef.current ||
          debounceTimerRef.current !== null
        ) {
          return;
        }

        if (cloud.error) {
          setSyncStatus("offline");
          return;
        }

        if (
          cloud.state &&
          cloud.updatedAt &&
          (!lastCloudUpdatedAtRef.current ||
            cloud.updatedAt > lastCloudUpdatedAtRef.current)
        ) {
          lastPersistedSeqRef.current = userMutationSeqRef.current;
          lastCloudUpdatedAtRef.current = cloud.updatedAt;
          saveStateForKey(cloud.state, getUserStorageKey(userId));
          setState(cloud.state);
          setLastSyncedAt(cloud.updatedAt);
          setSyncStatus("synced");
        }
      });
    };

    const intervalId = window.setInterval(syncClock, 60_000);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", syncClock);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", syncClock);
    };
  }, [sandboxMode, isHydrated, isSupabaseEnabled, userId]);

  // Load initial Google Calendar auto-sync preference for authenticated cloud users
  useEffect(() => {
    if (sandboxMode || !isHydrated || !isSupabaseEnabled || !userId || !supabase) {
      let cancelled = false;
      void Promise.resolve().then(() => {
        if (!cancelled) {
          setGoogleCalendarSyncEnabled(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    const client = supabase;
    let cancelled = false;

    async function loadGoogleCalendarStatus() {
      try {
        const {
          data: { session },
        } = await client.auth.getSession();
        if (cancelled || !session?.access_token) return;

        const response = await fetch("/api/google-calendar/status", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          cache: "no-store",
        });

        if (cancelled || !response.ok) return;
        const payload = (await response.json()) as {
          ok?: boolean;
          connected?: boolean;
          syncEnabled?: boolean;
        };
        if (cancelled) return;
        setGoogleCalendarSyncEnabled(
          Boolean(payload?.ok && payload?.connected && payload?.syncEnabled)
        );
      } catch {
        // Ignore silent status check errors
      }
    }

    void loadGoogleCalendarStatus();

    return () => {
      cancelled = true;
    };
  }, [sandboxMode, isHydrated, isSupabaseEnabled, userId]);

  // Lightweight signature of tasks excluding googleEventId to avoid sync loops
  const gcalTasksSignature = useMemo(() => {
    return state.tasks
      .map((t) =>
        [
          t.id,
          t.title,
          t.dateKey,
          t.time ?? "",
          t.completed ? "1" : "0",
          t.description ?? "",
          JSON.stringify(t.recurrence ?? null),
          JSON.stringify(t.checklist ?? []),
        ].join("|")
      )
      .join("\n");
  }, [state.tasks]);

  const lastObservedGcalSignatureRef = useRef<string | null>(null);
  const lastObservedGcalUserRef = useRef<string | null>(null);
  const lastObservedGcalMutationSeqRef = useRef(0);
  const gcalAutoSyncTimerRef = useRef<number | null>(null);
  const gcalSyncInFlightRef = useRef(false);
  const gcalPendingResyncRef = useRef(false);
  const gcalSyncEnabledRef = useRef(googleCalendarSyncEnabled);
  const runGoogleCalendarSyncRef = useRef<
    ((options?: { forceFlush?: boolean }) => Promise<GoogleCalendarSyncResult>) | null
  >(null);

  useEffect(() => {
    gcalSyncEnabledRef.current = googleCalendarSyncEnabled;
  }, [googleCalendarSyncEnabled]);

  const runGoogleCalendarSync = useCallback(
    async (options?: {
      forceFlush?: boolean;
    }): Promise<GoogleCalendarSyncResult> => {
      if (sandboxMode || !isSupabaseEnabled || !userId || !supabase) {
        return {
          ok: false,
          error: "Conta na nuvem indisponível para sincronizar.",
        };
      }

      if (activeTeamIdRef.current) {
        return {
          ok: false,
          error:
            "Sincronização do Google Agenda disponível apenas no seu espaço pessoal.",
        };
      }

      if (gcalSyncInFlightRef.current) {
        if (!options?.forceFlush) {
          gcalPendingResyncRef.current = true;
        }
        return {
          ok: false,
          error: "Uma sincronização já está em andamento. Aguarde um instante.",
          busy: true,
        };
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return {
          ok: false,
          error: "Sem conexão com a internet no momento.",
        };
      }

      if (gcalAutoSyncTimerRef.current !== null) {
        window.clearTimeout(gcalAutoSyncTimerRef.current);
        gcalAutoSyncTimerRef.current = null;
      }

      const client = supabase;
      const targetUserId = userId;
      gcalSyncInFlightRef.current = true;

      try {
        if (
          options?.forceFlush ||
          isDirtyRef.current ||
          debounceTimerRef.current !== null
        ) {
          const flushed = await flushCloudWorkspaceNow();
          if (activeUserIdRef.current !== targetUserId) {
            return {
              ok: false,
              error: "Sessão alterada durante a sincronização.",
            };
          }
          if (!flushed && !options?.forceFlush) {
            return {
              ok: false,
              error: "Não foi possível salvar suas alterações antes do sync.",
            };
          }
        }

        const {
          data: { session },
        } = await client.auth.getSession();

        if (
          !session?.access_token ||
          activeUserIdRef.current !== targetUserId
        ) {
          return {
            ok: false,
            error: "Sessão expirada. Entre novamente para sincronizar.",
          };
        }

        const response = await fetch("/api/google-calendar/sync", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ timezone: getBrowserTimezone() }),
          cache: "no-store",
        });

        if (activeUserIdRef.current !== targetUserId) {
          return {
            ok: false,
            error: "Sessão alterada durante a sincronização.",
          };
        }

        const payload = (await response.json().catch(() => ({}))) as {
          ok?: boolean;
          created?: number;
          updated?: number;
          deleted?: number;
          syncedAt?: string;
          taskEventIds?: Record<string, string | null>;
          error?: string;
        };

        if (!response.ok || !payload.ok) {
          if (response.status === 404) {
            setGoogleCalendarSyncEnabled(false);
            return {
              ok: false,
              error:
                payload.error ||
                "Google Agenda não está conectado nesta conta.",
              disconnected: true,
            };
          }
          return {
            ok: false,
            error:
              payload.error ||
              "Não foi possível sincronizar com o Google Agenda.",
          };
        }

        if (payload.taskEventIds && typeof payload.taskEventIds === "object") {
          applyGoogleEventIds(payload.taskEventIds);
        }

        return {
          ok: true,
          created: Number(payload.created ?? 0),
          updated: Number(payload.updated ?? 0),
          deleted: Number(payload.deleted ?? 0),
          syncedAt:
            typeof payload.syncedAt === "string"
              ? payload.syncedAt
              : new Date().toISOString(),
        };
      } catch {
        return {
          ok: false,
          error: "Erro de conexão durante a sincronização.",
        };
      } finally {
        gcalSyncInFlightRef.current = false;

        if (gcalPendingResyncRef.current) {
          gcalPendingResyncRef.current = false;
          if (
            activeUserIdRef.current === targetUserId &&
            gcalSyncEnabledRef.current
          ) {
            if (gcalAutoSyncTimerRef.current !== null) {
              window.clearTimeout(gcalAutoSyncTimerRef.current);
            }
            gcalAutoSyncTimerRef.current = window.setTimeout(() => {
              gcalAutoSyncTimerRef.current = null;
              void runGoogleCalendarSyncRef.current?.({ forceFlush: false });
            }, 2000);
          }
        }
      }
    },
    [
      sandboxMode,
      isSupabaseEnabled,
      userId,
      flushCloudWorkspaceNow,
      applyGoogleEventIds,
    ]
  );

  useEffect(() => {
    runGoogleCalendarSyncRef.current = runGoogleCalendarSync;
  }, [runGoogleCalendarSync]);

  const syncGoogleCalendarNow = useCallback(async () => {
    return runGoogleCalendarSync({ forceFlush: true });
  }, [runGoogleCalendarSync]);

  // Background debounced (~2s) auto-sync to Google Calendar when tasks mutate
  useEffect(() => {
    if (gcalAutoSyncTimerRef.current !== null) {
      window.clearTimeout(gcalAutoSyncTimerRef.current);
      gcalAutoSyncTimerRef.current = null;
    }

    if (
      sandboxMode ||
      !isHydrated ||
      !isSupabaseEnabled ||
      !userId ||
      !supabase ||
      isViewingTeam
    ) {
      lastObservedGcalSignatureRef.current = null;
      lastObservedGcalUserRef.current = null;
      lastObservedGcalMutationSeqRef.current = userMutationSeqRef.current;
      gcalPendingResyncRef.current = false;
      return;
    }

    if (
      lastObservedGcalUserRef.current !== userId ||
      lastObservedGcalSignatureRef.current === null
    ) {
      lastObservedGcalUserRef.current = userId;
      lastObservedGcalSignatureRef.current = gcalTasksSignature;
      lastObservedGcalMutationSeqRef.current = userMutationSeqRef.current;
      return;
    }

    if (gcalTasksSignature === lastObservedGcalSignatureRef.current) {
      return;
    }

    const hadUserMutation =
      userMutationSeqRef.current > lastObservedGcalMutationSeqRef.current;
    lastObservedGcalSignatureRef.current = gcalTasksSignature;
    lastObservedGcalMutationSeqRef.current = userMutationSeqRef.current;

    if (!googleCalendarSyncEnabled || !hadUserMutation) {
      return;
    }

    if (gcalSyncInFlightRef.current) {
      gcalPendingResyncRef.current = true;
      return;
    }

    gcalAutoSyncTimerRef.current = window.setTimeout(() => {
      gcalAutoSyncTimerRef.current = null;
      void runGoogleCalendarSync({ forceFlush: false });
    }, 2000);

    return () => {
      if (gcalAutoSyncTimerRef.current !== null) {
        window.clearTimeout(gcalAutoSyncTimerRef.current);
        gcalAutoSyncTimerRef.current = null;
      }
    };
  }, [
    sandboxMode,
    isHydrated,
    isSupabaseEnabled,
    userId,
    isViewingTeam,
    gcalTasksSignature,
    googleCalendarSyncEnabled,
    runGoogleCalendarSync,
  ]);

  const markPendingCloudStatus = useCallback(() => {
    if (sandboxMode || !isSupabaseEnabled || !userId) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSyncStatus("offline");
    } else {
      setSyncStatus("saving");
    }
  }, [sandboxMode, isSupabaseEnabled, userId]);

  const commitState = useCallback(
    (updater: (prev: AppState) => AppState) => {
      if (isReadOnlyRef.current) return;
      syncRequestIdRef.current += 1;
      userMutationSeqRef.current += 1;
      markPendingCloudStatus();
      setState((prev) => updater(prev));
    },
    [markPendingCloudStatus]
  );

  const allowedModulesKey = activeTeam
    ? activeTeam.myAllowedModules.join(",") || "week"
    : ["overview", ...state.profile.enabledModules].join(",");

  const activeModuleList = computeAllowedModules(allowedModulesKey);

  const activeModule: ModuleId = activeModuleList.includes(activeModuleState)
    ? activeModuleState
    : (activeModuleList[0] ?? "overview");

  const setActiveModule = useCallback(
    (moduleId: ModuleId) => {
      const currentAllowed = computeAllowedModules(allowedModulesKey);
      if (currentAllowed.includes(moduleId)) {
        setActiveModuleState(moduleId);
      } else if (currentAllowed[0]) {
        setActiveModuleState(currentAllowed[0]);
      }
    },
    [allowedModulesKey]
  );

  const retryCloudSync = useCallback(async () => {
    if (sandboxMode || !isSupabaseEnabled || !userId || isReadOnlyRef.current) {
      return;
    }
    cancelPendingCloudSync();
    await flushCloudSync(
      userId,
      latestStateRef.current,
      activeTeamIdRef.current
    );
  }, [
    sandboxMode,
    isSupabaseEnabled,
    userId,
    cancelPendingCloudSync,
    flushCloudSync,
  ]);

  const completeOnboarding = useCallback(
    (payload: OnboardingPayload) => {
      if (isReadOnlyRef.current || activeTeamIdRef.current) return;
      const next = createInitialStateFromOnboarding(payload, new Date());
      syncRequestIdRef.current += 1;
      userMutationSeqRef.current += 1;
      latestStateRef.current = next;
      markPendingCloudStatus();
      setState(next);
      setActiveModuleState("overview");

      if (!sandboxMode && isSupabaseEnabled && userId) {
        lastPersistedSeqRef.current = userMutationSeqRef.current;
        saveStateForKey(next, getUserStorageKey(userId));
        cancelPendingCloudSync();
        void flushCloudSync(userId, next);
      }
    },
    [
      sandboxMode,
      isSupabaseEnabled,
      userId,
      markPendingCloudStatus,
      cancelPendingCloudSync,
      flushCloudSync,
    ]
  );

  const updateProfile = useCallback(
    (patch: {
      name?: string;
      waterGoalMl?: number;
      yearlyBooksGoal?: number;
      enabledModules?: ModuleId[];
    }) => {
      commitState((prev) => {
        const nextWaterGoal = patch.waterGoalMl ?? prev.profile.waterGoalMl;
        const nextModules = patch.enabledModules
          ? patch.enabledModules.includes("overview")
            ? patch.enabledModules
            : (["overview", ...patch.enabledModules] as ModuleId[])
          : prev.profile.enabledModules;

        const nextHabits =
          patch.waterGoalMl !== undefined
            ? prev.habits.map((h) =>
                h.isWater || h.id === "habit-agua"
                  ? { ...h, dailyTarget: nextWaterGoal }
                  : h
              )
            : prev.habits;

        return {
          ...prev,
          profile: {
            ...prev.profile,
            name: patch.name !== undefined ? patch.name : prev.profile.name,
            waterGoalMl: nextWaterGoal,
            yearlyBooksGoal:
              patch.yearlyBooksGoal !== undefined
                ? Math.max(1, patch.yearlyBooksGoal)
                : prev.profile.yearlyBooksGoal,
            enabledModules: nextModules,
          },
          habits: nextHabits,
        };
      });
    },
    [commitState]
  );

  const toggleModule = useCallback(
    (moduleId: ModuleId) => {
      if (moduleId === "overview") return;
      commitState((prev) => {
        const has = prev.profile.enabledModules.includes(moduleId);
        const nextModules = has
          ? prev.profile.enabledModules.filter((m) => m !== moduleId)
          : [...prev.profile.enabledModules, moduleId];
        return {
          ...prev,
          profile: {
            ...prev.profile,
            enabledModules: nextModules,
          },
        };
      });
    },
    [commitState]
  );

  const authorStamp = useCallback(() => {
    if (sandboxMode || !isSupabaseEnabled || !userId) {
      return {};
    }
    return {
      updatedById: userId,
      updatedByName: resolvedActorName,
      updatedAt: new Date().toISOString(),
    };
  }, [sandboxMode, isSupabaseEnabled, userId, resolvedActorName]);

  const buildActivityEntry = useCallback(
    (entryType: ItemActivityEntryType, message: string): ItemActivityEntry => ({
      id: createId("act"),
      actorId: userId ?? "local",
      actorName: resolvedActorName,
      ...(authAvatarUrl ? { actorAvatarUrl: authAvatarUrl } : {}),
      entryType,
      message,
      createdAt: new Date().toISOString(),
    }),
    [authAvatarUrl, resolvedActorName, userId]
  );

  // Tasks & Categories
  const addTask = useCallback(
    (input: {
      title: string;
      dateKey: string;
      time?: string;
      category?: string;
      description?: string;
      startDate?: string;
      checklist?: TaskChecklistItem[];
      recurrence?: TaskRecurrence;
      assignees?: CollaborativeAssignee[];
    }) => {
      if (isReadOnlyRef.current) return;
      const trimmed = input.title.trim();
      if (!trimmed) return;
      const cleanAssignees = sanitizeAssigneesInput(input.assignees);
      const initialHistory = isCollaborativeSpace
        ? [
            ...(cleanAssignees
              ? [
                  buildActivityEntry(
                    "log",
                    `escalou ${formatAssigneeNames(cleanAssignees)} como responsável`
                  ),
                ]
              : []),
            buildActivityEntry("log", "criou esta tarefa"),
          ]
        : undefined;

      const newTask: TaskItem = {
        id: createId("task"),
        title: trimmed,
        dateKey: input.dateKey,
        time: input.time?.trim() || undefined,
        category: input.category ?? "foco",
        completed: false,
        createdAt: new Date().toISOString(),
        description: input.description?.trim() || undefined,
        startDate: input.startDate ?? (input.dateKey || undefined),
        checklist: input.checklist ?? [],
        recurrence: input.recurrence ?? { type: "none" },
        completedDates: [],
        ...(cleanAssignees ? { assignees: cleanAssignees } : {}),
        ...(initialHistory ? { activityHistory: initialHistory } : {}),
        ...(userId && !sandboxMode && isSupabaseEnabled
          ? { createdById: userId }
          : {}),
        ...authorStamp(),
      };
      const hadZeroTasksBefore = latestStateRef.current.tasks.length === 0;

      commitState((prev) => ({
        ...prev,
        tasks: [newTask, ...prev.tasks],
      }));

      logActivity({
        module: "week",
        action: "created",
        entityTitle: trimmed,
        entityId: newTask.id,
        entryType: "log",
        details: cleanAssignees
          ? `criou esta tarefa e escalou ${formatAssigneeNames(cleanAssignees)}`
          : "criou esta tarefa",
      });

      if (!sandboxMode && hadZeroTasksBefore && typeof window !== "undefined") {
        const firstTaskKey = `cl_first_task_tracked:${userId ?? "local"}`;
        try {
          if (!window.localStorage.getItem(firstTaskKey)) {
            window.localStorage.setItem(firstTaskKey, "1");
            trackEvent("onboarding_first_task_created", {
              source: activeModuleState,
            });
          }
        } catch {
          // Ignore storage restrictions
        }
      }
    },
    [
      activeModuleState,
      authorStamp,
      buildActivityEntry,
      commitState,
      isCollaborativeSpace,
      isSupabaseEnabled,
      logActivity,
      sandboxMode,
      userId,
    ]
  );

  const updateTask = useCallback(
    (taskId: string, patch: Partial<Omit<TaskItem, "id" | "createdAt">>) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.tasks.find((t) => t.id === taskId);
      const stamp = authorStamp();
      const normalizedPatch: Partial<Omit<TaskItem, "id" | "createdAt">> = {
        ...patch,
      };
      if (patch.assignees !== undefined) {
        normalizedPatch.assignees = sanitizeAssigneesInput(patch.assignees);
      }

      const logMessages: string[] = [];
      if (isCollaborativeSpace && existing) {
        if (patch.assignees !== undefined) {
          const { added, removed } = diffAssignees(
            existing.assignees,
            normalizedPatch.assignees
          );
          if (added.length > 0) {
            logMessages.push(
              `escalou ${formatAssigneeNames(added)} como responsável`
            );
          }
          if (removed.length > 0) {
            logMessages.push(
              `removeu ${formatAssigneeNames(removed)} dos responsáveis`
            );
          }
        }

        const dateChanged =
          (patch.dateKey !== undefined && patch.dateKey !== existing.dateKey) ||
          (patch.startDate !== undefined &&
            (patch.startDate || undefined) !== (existing.startDate || undefined));
        if (dateChanged) {
          logMessages.push("alterou a data de entrega");
        }

        const timeChanged =
          patch.time !== undefined &&
          (patch.time?.trim() || undefined) !== (existing.time?.trim() || undefined);
        if (timeChanged) {
          logMessages.push("alterou o horário");
        }

        const descriptionChanged =
          patch.description !== undefined &&
          (patch.description?.trim() || undefined) !==
            (existing.description?.trim() || undefined);
        if (descriptionChanged) {
          logMessages.push("atualizou a descrição");
        }

        const checklistChanged =
          patch.checklist !== undefined &&
          JSON.stringify(patch.checklist) !==
            JSON.stringify(existing.checklist ?? []);
        if (checklistChanged) {
          logMessages.push("atualizou o checklist");
        }

        const detailsChanged =
          (patch.title !== undefined &&
            patch.title.trim() !== existing.title.trim()) ||
          (patch.category !== undefined && patch.category !== existing.category) ||
          (patch.recurrence !== undefined &&
            JSON.stringify(patch.recurrence) !==
              JSON.stringify(existing.recurrence ?? { type: "none" }));
        if (detailsChanged) {
          logMessages.push("atualizou os detalhes da tarefa");
        }
      }

      const logEntries = logMessages.map((msg) =>
        buildActivityEntry("log", msg)
      );

      commitState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                ...normalizedPatch,
                ...(logEntries.length > 0
                  ? {
                      activityHistory: prependActivityHistory(
                        t.activityHistory,
                        logEntries
                      ),
                    }
                  : {}),
                ...stamp,
              }
            : t
        ),
      }));
      if (existing) {
        logActivity({
          module: "week",
          action: "updated",
          entityTitle: (patch.title ?? existing.title).trim() || "Tarefa",
          entityId: taskId,
          entryType: "log",
          details:
            logMessages.length > 0 ? logMessages.join("; ") : undefined,
        });
      }
    },
    [
      authorStamp,
      buildActivityEntry,
      commitState,
      isCollaborativeSpace,
      logActivity,
    ]
  );

  const toggleTask = useCallback(
    (taskId: string, dateKey?: string) => {
      if (isReadOnlyRef.current) return;
      const targetKey = dateKey ?? todayKey;
      const existing = latestStateRef.current.tasks.find((t) => t.id === taskId);
      const stamp = authorStamp();
      let becameCompleted = false;
      if (existing) {
        if (existing.recurrence && existing.recurrence.type !== "none") {
          becameCompleted = !(existing.completedDates ?? []).includes(targetKey);
        } else {
          becameCompleted = !existing.completed;
        }
      }
      const statusMessage = becameCompleted
        ? "concluiu esta tarefa"
        : "reabriu esta tarefa";
      const statusEntry =
        isCollaborativeSpace && existing
          ? [buildActivityEntry("log", statusMessage)]
          : [];

      commitState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const nextHistory =
            statusEntry.length > 0
              ? {
                  activityHistory: prependActivityHistory(
                    t.activityHistory,
                    statusEntry
                  ),
                }
              : {};
          const completedByPatch =
            userId && !sandboxMode && isSupabaseEnabled
              ? { completedById: becameCompleted ? userId : undefined }
              : {};
          if (t.recurrence && t.recurrence.type !== "none") {
            const dates = t.completedDates ?? [];
            const exists = dates.includes(targetKey);
            return {
              ...t,
              completedDates: exists
                ? dates.filter((d) => d !== targetKey)
                : [...dates, targetKey],
              ...completedByPatch,
              ...nextHistory,
              ...stamp,
            };
          }
          return {
            ...t,
            completed: !t.completed,
            ...completedByPatch,
            ...nextHistory,
            ...stamp,
          };
        }),
      }));
      if (existing) {
        logActivity({
          module: "week",
          action: becameCompleted ? "completed" : "updated",
          entityTitle: existing.title,
          entityId: taskId,
          entryType: "log",
          details: statusMessage,
        });
      }
    },
    [
      authorStamp,
      buildActivityEntry,
      commitState,
      isCollaborativeSpace,
      isSupabaseEnabled,
      logActivity,
      sandboxMode,
      todayKey,
      userId,
    ]
  );

  const addTaskComment = useCallback(
    (taskId: string, text: string) => {
      if (isReadOnlyRef.current) return;
      const clean = sanitizeCommentText(text);
      if (!clean) return;
      const existing = latestStateRef.current.tasks.find((t) => t.id === taskId);
      if (!existing) return;

      const commentEntry = buildActivityEntry("comment", clean);
      const stamp = authorStamp();

      commitState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                activityHistory: prependActivityHistory(t.activityHistory, [
                  commentEntry,
                ]),
                ...stamp,
              }
            : t
        ),
      }));

      logActivity({
        module: "week",
        action: "commented",
        entityTitle: existing.title,
        entityId: taskId,
        entryType: "comment",
        details: clean,
      });
    },
    [authorStamp, buildActivityEntry, commitState, logActivity]
  );

  const deleteTask = useCallback(
    (taskId: string) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.tasks.find((t) => t.id === taskId);
      commitState((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
      }));
      if (existing) {
        logActivity({
          module: "week",
          action: "deleted",
          entityTitle: existing.title,
        });
      }
    },
    [commitState, logActivity]
  );

  const rolloverPendingTasksToTomorrow = useCallback(
    (fromDateKey?: string): number => {
      const anchorKey = fromDateKey ?? todayKey;
      const tomorrowKey = addDays(anchorKey, 1);
      const movedCount = state.tasks.filter(
        (task) =>
          task.dateKey.trim() !== "" &&
          (!task.recurrence || task.recurrence.type === "none") &&
          !task.completed &&
          task.dateKey <= anchorKey
      ).length;

      if (movedCount === 0) return 0;

      commitState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((task) =>
          task.dateKey.trim() !== "" &&
          (!task.recurrence || task.recurrence.type === "none") &&
          !task.completed &&
          task.dateKey <= anchorKey
            ? { ...task, dateKey: tomorrowKey }
            : task
        ),
      }));

      return movedCount;
    },
    [commitState, state.tasks, todayKey]
  );

  const addTaskCategory = useCallback(
    (input: { name: string; color: TaskTagColor }): TaskCategoryItem => {
      const created: TaskCategoryItem = {
        id: createId("cat"),
        name: input.name.trim() || "Tag",
        color: input.color,
      };
      commitState((prev) => ({
        ...prev,
        taskCategories: [...prev.taskCategories, created],
      }));
      return created;
    },
    [commitState]
  );

  const updateTaskCategory = useCallback(
    (id: string, patch: Partial<Omit<TaskCategoryItem, "id">>) => {
      commitState((prev) => ({
        ...prev,
        taskCategories: prev.taskCategories.map((c) =>
          c.id === id ? { ...c, ...patch } : c
        ),
      }));
    },
    [commitState]
  );

  const deleteTaskCategory = useCallback(
    (id: string) => {
      commitState((prev) => {
        if (prev.taskCategories.length <= 1) return prev;
        const remaining = prev.taskCategories.filter((c) => c.id !== id);
        const fallbackId = remaining[0]?.id ?? "foco";
        return {
          ...prev,
          taskCategories: remaining,
          tasks: prev.tasks.map((t) =>
            t.category === id ? { ...t, category: fallbackId } : t
          ),
          routineBlocks: prev.routineBlocks.map((b) =>
            b.category === id ? { ...b, category: fallbackId } : b
          ),
        };
      });
    },
    [commitState]
  );

  // Routine blocks
  const addRoutineBlock = useCallback(
    (block: Omit<RoutineBlock, "id" | "completedDates">) => {
      const created: RoutineBlock = {
        ...block,
        id: createId("routine"),
        completedDates: [],
      };
      commitState((prev) => ({
        ...prev,
        routineBlocks: [...prev.routineBlocks, created].sort((a, b) =>
          a.startTime.localeCompare(b.startTime)
        ),
      }));
    },
    [commitState]
  );

  const updateRoutineBlock = useCallback(
    (id: string, patch: Partial<Omit<RoutineBlock, "id">>) => {
      commitState((prev) => ({
        ...prev,
        routineBlocks: prev.routineBlocks
          .map((b) => (b.id === id ? { ...b, ...patch } : b))
          .sort((a, b) => a.startTime.localeCompare(b.startTime)),
      }));
    },
    [commitState]
  );

  const deleteRoutineBlock = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        routineBlocks: prev.routineBlocks.filter((b) => b.id !== id),
      }));
    },
    [commitState]
  );

  const toggleRoutineBlockForDate = useCallback(
    (id: string, dateKey: string) => {
      commitState((prev) => ({
        ...prev,
        routineBlocks: prev.routineBlocks.map((b) => {
          if (b.id !== id) return b;
          const exists = b.completedDates.includes(dateKey);
          return {
            ...b,
            completedDates: exists
              ? b.completedDates.filter((d) => d !== dateKey)
              : [...b.completedDates, dateKey],
          };
        }),
      }));
    },
    [commitState]
  );

  // Habits & Water (any habit can now be edited, hidden, or deleted freely)
  const addHabit = useCallback(
    (habit: Omit<HabitDefinition, "id">) => {
      if (isReadOnlyRef.current) return;
      const created: HabitDefinition = {
        ...habit,
        id: createId("habit"),
      };
      commitState((prev) => ({
        ...prev,
        habits: [...prev.habits, created],
      }));
      logActivity({
        module: "habits",
        action: "created",
        entityTitle: created.name,
      });
    },
    [commitState, logActivity]
  );

  const updateHabit = useCallback(
    (id: string, patch: Partial<Omit<HabitDefinition, "id">>) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.habits.find((h) => h.id === id);
      commitState((prev) => {
        const targetHabit = prev.habits.find((h) => h.id === id);
        const nextHabits = prev.habits.map((h) =>
          h.id === id ? { ...h, ...patch } : h
        );
        const nextWaterGoal =
          (targetHabit?.isWater || id === "habit-agua") &&
          patch.dailyTarget !== undefined
            ? patch.dailyTarget
            : prev.profile.waterGoalMl;

        return {
          ...prev,
          habits: nextHabits,
          profile: {
            ...prev.profile,
            waterGoalMl: nextWaterGoal,
          },
        };
      });
      if (existing) {
        logActivity({
          module: "habits",
          action: "updated",
          entityTitle: (patch.name ?? existing.name).trim() || "Hábito",
        });
      }
    },
    [commitState, logActivity]
  );

  const toggleHabitHidden = useCallback(
    (id: string) => {
      if (isReadOnlyRef.current) return;
      commitState((prev) => ({
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === id ? { ...h, hidden: !h.hidden } : h
        ),
      }));
    },
    [commitState]
  );

  const deleteHabit = useCallback(
    (id: string) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.habits.find((h) => h.id === id);
      commitState((prev) => ({
        ...prev,
        habits: prev.habits.filter((h) => h.id !== id),
      }));
      if (existing) {
        logActivity({
          module: "habits",
          action: "deleted",
          entityTitle: existing.name,
        });
      }
    },
    [commitState, logActivity]
  );

  const toggleBooleanHabit = useCallback(
    (habitId: string, dateKey: string) => {
      if (isReadOnlyRef.current) return;
      const targetHabit = latestStateRef.current.habits.find(
        (h) => h.id === habitId
      );
      const prevVal =
        latestStateRef.current.habitLogs[dateKey]?.[habitId] ?? 0;
      const completing = prevVal < 1;

      commitState((prev) => {
        const dayLog = prev.habitLogs[dateKey] ?? {};
        const current = dayLog[habitId] ?? 0;
        const nextVal = current >= 1 ? 0 : 1;
        return {
          ...prev,
          habitLogs: {
            ...prev.habitLogs,
            [dateKey]: {
              ...dayLog,
              [habitId]: nextVal,
            },
          },
        };
      });

      if (targetHabit) {
        logActivity({
          module: "habits",
          action: completing ? "completed" : "updated",
          entityTitle: targetHabit.name,
        });
      }

      if (!sandboxMode && completing) {
        trackEvent("habit_completed", { habit_kind: "boolean" });
      }
    },
    [commitState, logActivity, sandboxMode]
  );

  const setHabitValue = useCallback(
    (habitId: string, dateKey: string, value: number) => {
      if (isReadOnlyRef.current) return;
      const safe = Math.max(0, Math.round(value));
      const targetHabit = latestStateRef.current.habits.find(
        (h) => h.id === habitId
      );
      const prevVal =
        latestStateRef.current.habitLogs[dateKey]?.[habitId] ?? 0;
      const target = targetHabit?.dailyTarget ?? 1;
      const completing = prevVal < target && safe >= target;

      commitState((prev) => {
        const dayLog = prev.habitLogs[dateKey] ?? {};
        return {
          ...prev,
          habitLogs: {
            ...prev.habitLogs,
            [dateKey]: {
              ...dayLog,
              [habitId]: safe,
            },
          },
        };
      });

      if (targetHabit) {
        logActivity({
          module: "habits",
          action: completing ? "completed" : "updated",
          entityTitle: targetHabit.name,
          coalesceKey: `habit:${habitId}:${dateKey}`,
        });
      }

      if (!sandboxMode && completing) {
        trackEvent("habit_completed", {
          habit_kind: targetHabit?.kind ?? "quantitative",
        });
      }
    },
    [commitState, logActivity, sandboxMode]
  );

  const addHabitValue = useCallback(
    (habitId: string, dateKey: string, delta: number) => {
      if (isReadOnlyRef.current) return;
      const targetHabit = latestStateRef.current.habits.find(
        (h) => h.id === habitId
      );
      const prevVal =
        latestStateRef.current.habitLogs[dateKey]?.[habitId] ?? 0;
      const nextValEstimate = Math.max(0, prevVal + delta);
      const target = targetHabit?.dailyTarget ?? 1;
      const completing = prevVal < target && nextValEstimate >= target;

      commitState((prev) => {
        const dayLog = prev.habitLogs[dateKey] ?? {};
        const current = dayLog[habitId] ?? 0;
        const nextVal = Math.max(0, current + delta);
        return {
          ...prev,
          habitLogs: {
            ...prev.habitLogs,
            [dateKey]: {
              ...dayLog,
              [habitId]: nextVal,
            },
          },
        };
      });

      if (targetHabit) {
        logActivity({
          module: "habits",
          action: completing ? "completed" : "updated",
          entityTitle: targetHabit.name,
          coalesceKey: `habit:${habitId}:${dateKey}`,
        });
      }

      if (!sandboxMode && completing) {
        trackEvent("habit_completed", {
          habit_kind: targetHabit?.kind ?? "quantitative",
        });
      }
    },
    [commitState, logActivity, sandboxMode]
  );

  const activeWaterHabit = useMemo(() => {
    return (
      state.habits.find(
        (h) =>
          !h.hidden &&
          (h.isWater ||
            h.id === "habit-agua" ||
            h.name.toLowerCase() === "água")
      ) ?? null
    );
  }, [state.habits]);

  const waterHabitId = activeWaterHabit?.id ?? "habit-agua";

  const getWaterTodayMl = useCallback(
    (dateKey?: string): number => {
      const key = dateKey ?? todayKey;
      return state.habitLogs[key]?.[waterHabitId] ?? 0;
    },
    [state.habitLogs, todayKey, waterHabitId]
  );

  const addWaterMl = useCallback(
    (deltaMl: number, dateKey?: string) => {
      const key = dateKey ?? todayKey;
      addHabitValue(waterHabitId, key, deltaMl);
    },
    [addHabitValue, todayKey, waterHabitId]
  );

  // Goals & Categories
  const addGoalCategory = useCallback(
    (name: string, color: GoalCategoryColor): GoalCategoryItem | null => {
      const cleanName = name.trim().slice(0, 40);
      if (!cleanName) return null;

      const existing = latestStateRef.current.goalCategories.find(
        (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
      );
      if (existing) {
        return null;
      }

      const created: GoalCategoryItem = {
        id: createId("gcat"),
        name: cleanName,
        color,
        isDefault: false,
      };

      commitState((prev) => {
        if (
          prev.goalCategories.some(
            (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
          )
        ) {
          return prev;
        }
        return {
          ...prev,
          goalCategories: [...prev.goalCategories, created],
        };
      });

      return created;
    },
    [commitState]
  );

  const updateGoalCategory = useCallback(
    (id: string, patch: { name?: string; color?: GoalCategoryColor }) => {
      commitState((prev) => {
        const target = prev.goalCategories.find((c) => c.id === id);
        if (!target) return prev;

        const nextName =
          patch.name !== undefined ? patch.name.slice(0, 40) : target.name;

        return {
          ...prev,
          goalCategories: prev.goalCategories.map((c) =>
            c.id === id
              ? {
                  ...c,
                  name: nextName,
                  color: patch.color ?? c.color,
                }
              : c
          ),
        };
      });
    },
    [commitState]
  );

  const deleteGoalCategory = useCallback(
    (id: string) => {
      commitState((prev) => {
        if (prev.goalCategories.length <= 1) return prev;
        const remaining = prev.goalCategories.filter((c) => c.id !== id);
        if (remaining.length === prev.goalCategories.length) return prev;
        const fallbackArea = remaining[0].id;

        return {
          ...prev,
          goalCategories: remaining,
          goals: prev.goals.map((g) =>
            g.area === id ? { ...g, area: fallbackArea } : g
          ),
        };
      });
    },
    [commitState]
  );

  const addGoal = useCallback(
    (goal: Omit<Goal2027, "id" | "createdAt">) => {
      if (isReadOnlyRef.current) return;
      const created: Goal2027 = {
        ...goal,
        id: createId("goal"),
        progress: Math.max(0, Math.min(100, Math.round(goal.progress))),
        createdAt: new Date().toISOString(),
        ...authorStamp(),
      };
      commitState((prev) => ({
        ...prev,
        goals: [created, ...prev.goals],
      }));

      logActivity({
        module: "goals",
        action: "created",
        entityTitle: created.title,
      });

      if (!sandboxMode) {
        trackEvent("goal_created", {
          area: goal.area,
          horizon: goal.horizon ?? "custom",
        });
      }
    },
    [authorStamp, commitState, logActivity, sandboxMode]
  );

  const updateGoal = useCallback(
    (id: string, patch: Partial<Omit<Goal2027, "id" | "createdAt">>) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.goals.find((g) => g.id === id);
      const stamp = authorStamp();
      const nextProgressEst =
        patch.progress !== undefined
          ? Math.max(0, Math.min(100, Math.round(patch.progress)))
          : existing?.progress ?? 0;
      const becameCompleted =
        existing !== undefined && existing.progress < 100 && nextProgressEst >= 100;

      commitState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== id) return g;
          const nextProgress =
            patch.progress !== undefined
              ? Math.max(0, Math.min(100, Math.round(patch.progress)))
              : g.progress;
          return { ...g, ...patch, progress: nextProgress, ...stamp };
        }),
      }));

      if (existing) {
        logActivity({
          module: "goals",
          action: becameCompleted ? "completed" : "updated",
          entityTitle: (patch.title ?? existing.title).trim() || "Meta",
          coalesceKey:
            patch.progress !== undefined && !becameCompleted
              ? `goal-progress:${id}`
              : undefined,
        });
      }
    },
    [authorStamp, commitState, logActivity]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.goals.find((g) => g.id === id);
      commitState((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== id),
      }));
      if (existing) {
        logActivity({
          module: "goals",
          action: "deleted",
          entityTitle: existing.title,
        });
      }
    },
    [commitState, logActivity]
  );

  const toggleGoalMilestone = useCallback(
    (goalId: string, milestoneId: string) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.goals.find(
        (g) => g.id === goalId
      );
      const stamp = authorStamp();
      commitState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== goalId) return g;
          const nextMilestones = g.milestones.map((m) =>
            m.id === milestoneId ? { ...m, completed: !m.completed } : m
          );
          const nextProgress =
            nextMilestones.length > 0
              ? Math.round(
                  (nextMilestones.filter((m) => m.completed).length /
                    nextMilestones.length) *
                    100
                )
              : g.progress;
          return {
            ...g,
            milestones: nextMilestones,
            progress: nextProgress,
            ...stamp,
          };
        }),
      }));
      if (existing) {
        const milestone = existing.milestones.find((m) => m.id === milestoneId);
        logActivity({
          module: "goals",
          action: milestone && !milestone.completed ? "completed" : "updated",
          entityTitle: existing.title,
        });
      }
    },
    [authorStamp, commitState, logActivity]
  );

  // Books & Quotes
  const addBook = useCallback(
    (book: Omit<BookItem, "id">) => {
      if (isReadOnlyRef.current) return;
      const created: BookItem = {
        ...book,
        id: createId("book"),
        totalPages: Math.max(1, book.totalPages),
        currentPage: Math.max(0, Math.min(book.totalPages, book.currentPage)),
      };
      commitState((prev) => ({
        ...prev,
        books: [created, ...prev.books],
      }));
      logActivity({
        module: "reading",
        action: "created",
        entityTitle: created.title,
      });
    },
    [commitState, logActivity]
  );

  const updateBook = useCallback(
    (id: string, patch: Partial<Omit<BookItem, "id">>) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.books.find((b) => b.id === id);
      commitState((prev) => ({
        ...prev,
        books: prev.books.map((b) => {
          if (b.id !== id) return b;
          const totalPages = Math.max(1, patch.totalPages ?? b.totalPages);
          const rawCurrent = patch.currentPage ?? b.currentPage;
          const currentPage = Math.max(0, Math.min(totalPages, rawCurrent));
          const autoFinished =
            currentPage >= totalPages && patch.status === undefined
              ? "finished"
              : patch.status ?? b.status;
          return {
            ...b,
            ...patch,
            totalPages,
            currentPage: autoFinished === "finished" ? totalPages : currentPage,
            status: autoFinished,
            finishedAt:
              autoFinished === "finished"
                ? patch.finishedAt ?? b.finishedAt ?? todayKey
                : undefined,
          };
        }),
      }));
      if (existing) {
        const total = Math.max(1, patch.totalPages ?? existing.totalPages);
        const cur = patch.currentPage ?? existing.currentPage;
        const finished =
          existing.status !== "finished" &&
          (patch.status === "finished" || cur >= total);
        logActivity({
          module: "reading",
          action: finished ? "completed" : "updated",
          entityTitle: (patch.title ?? existing.title).trim() || "Livro",
          coalesceKey: !finished ? `book:${id}` : undefined,
        });
      }
    },
    [commitState, logActivity, todayKey]
  );

  const deleteBook = useCallback(
    (id: string) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.books.find((b) => b.id === id);
      commitState((prev) => ({
        ...prev,
        books: prev.books.filter((b) => b.id !== id),
      }));
      if (existing) {
        logActivity({
          module: "reading",
          action: "deleted",
          entityTitle: existing.title,
        });
      }
    },
    [commitState, logActivity]
  );

  const addQuote = useCallback(
    (quote: Omit<BookQuote, "id" | "createdAt">) => {
      if (isReadOnlyRef.current) return;
      const created: BookQuote = {
        ...quote,
        id: createId("quote"),
        createdAt: new Date().toISOString(),
      };
      commitState((prev) => ({
        ...prev,
        quotes: [created, ...prev.quotes],
      }));
      logActivity({
        module: "reading",
        action: "created",
        entityTitle: quote.bookTitle || "Citação",
      });
    },
    [commitState, logActivity]
  );

  const deleteQuote = useCallback(
    (id: string) => {
      if (isReadOnlyRef.current) return;
      commitState((prev) => ({
        ...prev,
        quotes: prev.quotes.filter((q) => q.id !== id),
      }));
    },
    [commitState]
  );

  // Notes
  const addNote = useCallback(
    (
      initial?: Partial<Omit<NoteItem, "id" | "createdAt" | "updatedAt">>
    ): NoteItem => {
      const nowIso = new Date().toISOString();
      const stamp = authorStamp();
      const created: NoteItem = {
        id: createId("note"),
        title: initial?.title ?? "",
        content: initial?.content ?? "",
        contentHtml: initial?.contentHtml ?? "",
        pinned: initial?.pinned ?? false,
        tags: initial?.tags ?? [],
        checklist: initial?.checklist ?? [],
        createdAt: nowIso,
        updatedAt: nowIso,
        updatedByName: stamp.updatedByName,
      };
      if (isReadOnlyRef.current) return created;
      commitState((prev) => ({
        ...prev,
        notes: [created, ...prev.notes],
      }));
      logActivity({
        module: "notes",
        action: "created",
        entityTitle: created.title.trim() || "Nova nota",
      });
      return created;
    },
    [authorStamp, commitState, logActivity]
  );

  const updateNote = useCallback(
    (id: string, patch: Partial<Omit<NoteItem, "id" | "createdAt">>) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.notes.find((n) => n.id === id);
      const stamp = authorStamp();
      commitState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === id
            ? {
                ...n,
                ...patch,
                updatedAt: new Date().toISOString(),
                ...(stamp.updatedByName
                  ? { updatedByName: stamp.updatedByName }
                  : {}),
              }
            : n
        ),
      }));
      if (existing) {
        logActivity({
          module: "notes",
          action: "updated",
          entityTitle:
            (patch.title ?? existing.title).trim() || "Nota sem título",
          coalesceKey: `note:${id}`,
        });
      }
    },
    [authorStamp, commitState, logActivity]
  );

  const togglePinNote = useCallback(
    (id: string) => {
      if (isReadOnlyRef.current) return;
      commitState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === id ? { ...n, pinned: !n.pinned } : n
        ),
      }));
    },
    [commitState]
  );

  const deleteNote = useCallback(
    (id: string) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.notes.find((n) => n.id === id);
      commitState((prev) => ({
        ...prev,
        notes: prev.notes.filter((n) => n.id !== id),
      }));
      if (existing) {
        logActivity({
          module: "notes",
          action: "deleted",
          entityTitle: existing.title.trim() || "Nota",
        });
      }
    },
    [commitState, logActivity]
  );

  // Content (Social Media Studio)
  const addContentItem = useCallback(
    (
      item: Omit<ContentItem, "id" | "createdAt" | "platform"> & {
        platform?: SocialPlatform;
      }
    ) => {
      if (isReadOnlyRef.current) return;
      const cleanAssignees = sanitizeAssigneesInput(item.assignees);
      const normalizedPlatforms = getContentPlatforms({
        platform: item.platform ?? item.platforms?.[0] ?? "instagram",
        platforms: item.platforms,
      });
      const initialHistory = isCollaborativeSpace
        ? [
            ...(cleanAssignees
              ? [
                  buildActivityEntry(
                    "log",
                    `escalou ${formatAssigneeNames(cleanAssignees)} como responsável`
                  ),
                ]
              : []),
            buildActivityEntry("log", "criou esta peça"),
          ]
        : undefined;

      const created: ContentItem = {
        ...item,
        platform: normalizedPlatforms[0],
        platforms: normalizedPlatforms,
        id: createId("content"),
        createdAt: new Date().toISOString(),
        ...(cleanAssignees ? { assignees: cleanAssignees } : { assignees: undefined }),
        ...(initialHistory ? { activityHistory: initialHistory } : {}),
        ...(userId && !sandboxMode && isSupabaseEnabled
          ? { createdById: userId }
          : {}),
        ...authorStamp(),
      };
      commitState((prev) => ({
        ...prev,
        contentItems: [created, ...prev.contentItems],
      }));
      logActivity({
        module: "content",
        action: "created",
        entityTitle: created.title,
        entityId: created.id,
        entryType: "log",
        details: cleanAssignees
          ? `criou esta peça e escalou ${formatAssigneeNames(cleanAssignees)}`
          : "criou esta peça",
      });
    },
    [
      authorStamp,
      buildActivityEntry,
      commitState,
      isCollaborativeSpace,
      isSupabaseEnabled,
      logActivity,
      sandboxMode,
      userId,
    ]
  );

  const updateContentItem = useCallback(
    (id: string, patch: Partial<Omit<ContentItem, "id" | "createdAt">>) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.contentItems.find(
        (c) => c.id === id
      );
      const stamp = authorStamp();
      const normalizedPatch: Partial<Omit<ContentItem, "id" | "createdAt">> = {
        ...patch,
      };
      if (patch.assignees !== undefined) {
        normalizedPatch.assignees = sanitizeAssigneesInput(patch.assignees);
      }
      if (patch.platforms !== undefined || patch.platform !== undefined) {
        const nextPlatforms = getContentPlatforms({
          platform:
            patch.platform ??
            patch.platforms?.[0] ??
            existing?.platform ??
            "instagram",
          platforms:
            patch.platforms ?? (patch.platform ? [patch.platform] : undefined),
        });
        normalizedPatch.platforms = nextPlatforms;
        normalizedPatch.platform = nextPlatforms[0];
      }

      const logMessages: string[] = [];
      let stageChanged = false;
      if (isCollaborativeSpace && existing) {
        if (patch.assignees !== undefined) {
          const { added, removed } = diffAssignees(
            existing.assignees,
            normalizedPatch.assignees
          );
          if (added.length > 0) {
            logMessages.push(
              `escalou ${formatAssigneeNames(added)} como responsável`
            );
          }
          if (removed.length > 0) {
            logMessages.push(
              `removeu ${formatAssigneeNames(removed)} dos responsáveis`
            );
          }
        }

        if (patch.stage !== undefined && patch.stage !== existing.stage) {
          stageChanged = true;
          logMessages.push(`moveu para ${CONTENT_STAGE_LABELS[patch.stage]}`);
        }

        const dateChanged =
          patch.scheduledDate !== undefined &&
          (patch.scheduledDate?.trim() || undefined) !==
            (existing.scheduledDate?.trim() || undefined);
        if (dateChanged) {
          logMessages.push("alterou a data prevista");
        }

        const scriptChanged =
          (patch.script !== undefined && patch.script !== existing.script) ||
          (patch.hook !== undefined && patch.hook !== existing.hook);
        if (scriptChanged) {
          logMessages.push("atualizou o roteiro");
        }

        const checklistChanged =
          patch.checklist !== undefined &&
          JSON.stringify(patch.checklist) !==
            JSON.stringify(existing.checklist ?? []);
        if (checklistChanged) {
          logMessages.push("atualizou o checklist");
        }

        const platformsChanged =
          (patch.platforms !== undefined || patch.platform !== undefined) &&
          JSON.stringify(getContentPlatforms(existing)) !==
            JSON.stringify(
              normalizedPatch.platforms ?? getContentPlatforms(existing)
            );
        const detailsChanged =
          (patch.title !== undefined &&
            patch.title.trim() !== existing.title.trim()) ||
          platformsChanged ||
          (patch.format !== undefined && patch.format !== existing.format) ||
          (patch.pillar !== undefined && patch.pillar !== existing.pillar);
        if (detailsChanged) {
          logMessages.push("atualizou os detalhes da peça");
        }
      }

      const logEntries = logMessages.map((msg) =>
        buildActivityEntry("log", msg)
      );

      commitState((prev) => ({
        ...prev,
        contentItems: prev.contentItems.map((c) =>
          c.id === id
            ? {
                ...c,
                ...normalizedPatch,
                ...(logEntries.length > 0
                  ? {
                      activityHistory: prependActivityHistory(
                        c.activityHistory,
                        logEntries
                      ),
                    }
                  : {}),
                ...stamp,
              }
            : c
        ),
      }));
      if (existing) {
        logActivity({
          module: "content",
          action: stageChanged ? "moved" : "updated",
          entityTitle: (patch.title ?? existing.title).trim() || "Conteúdo",
          entityId: id,
          entryType: "log",
          details:
            logMessages.length > 0 ? logMessages.join("; ") : undefined,
        });
      }
    },
    [
      authorStamp,
      buildActivityEntry,
      commitState,
      isCollaborativeSpace,
      logActivity,
    ]
  );

  const moveContentStage = useCallback(
    (id: string, stage: ContentStage) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.contentItems.find(
        (c) => c.id === id
      );
      const stamp = authorStamp();
      const stageChanged = Boolean(existing && existing.stage !== stage);
      const moveMessage = `moveu para ${CONTENT_STAGE_LABELS[stage]}`;
      const moveEntry =
        isCollaborativeSpace && stageChanged
          ? [buildActivityEntry("log", moveMessage)]
          : [];

      commitState((prev) => ({
        ...prev,
        contentItems: prev.contentItems.map((c) =>
          c.id === id
            ? {
                ...c,
                stage,
                ...(moveEntry.length > 0
                  ? {
                      activityHistory: prependActivityHistory(
                        c.activityHistory,
                        moveEntry
                      ),
                    }
                  : {}),
                ...stamp,
              }
            : c
        ),
      }));
      if (existing && stageChanged) {
        logActivity({
          module: "content",
          action: "moved",
          entityTitle: existing.title,
          entityId: id,
          entryType: "log",
          details: moveMessage,
        });
      }
    },
    [
      authorStamp,
      buildActivityEntry,
      commitState,
      isCollaborativeSpace,
      logActivity,
    ]
  );

  const reorderContentItem = useCallback(
    (
      draggedId: string,
      targetStage: ContentStage,
      beforeItemId?: string | null
    ) => {
      if (isReadOnlyRef.current) return;
      const draggedExisting = latestStateRef.current.contentItems.find(
        (c) => c.id === draggedId
      );
      const stamp = authorStamp();
      const stageChanged = Boolean(
        draggedExisting && draggedExisting.stage !== targetStage
      );
      const moveMessage = `moveu para ${CONTENT_STAGE_LABELS[targetStage]}`;
      const moveEntry =
        isCollaborativeSpace && stageChanged
          ? [buildActivityEntry("log", moveMessage)]
          : [];

      commitState((prev) => {
        const dragged = prev.contentItems.find((c) => c.id === draggedId);
        if (!dragged) return prev;
        if (beforeItemId && beforeItemId === draggedId) return prev;

        const updatedItem: ContentItem = {
          ...dragged,
          stage: targetStage,
          ...(moveEntry.length > 0
            ? {
                activityHistory: prependActivityHistory(
                  dragged.activityHistory,
                  moveEntry
                ),
              }
            : {}),
          ...stamp,
        };
        const remaining = prev.contentItems.filter((c) => c.id !== draggedId);

        if (beforeItemId) {
          const targetIdx = remaining.findIndex((c) => c.id === beforeItemId);
          if (targetIdx !== -1) {
            return {
              ...prev,
              contentItems: [
                ...remaining.slice(0, targetIdx),
                updatedItem,
                ...remaining.slice(targetIdx),
              ],
            };
          }
        }

        // Append right after the last item in targetStage (or at end of list)
        let lastStageIdx = -1;
        for (let i = 0; i < remaining.length; i++) {
          if (remaining[i].stage === targetStage) {
            lastStageIdx = i;
          }
        }

        if (lastStageIdx !== -1) {
          return {
            ...prev,
            contentItems: [
              ...remaining.slice(0, lastStageIdx + 1),
              updatedItem,
              ...remaining.slice(lastStageIdx + 1),
            ],
          };
        }

        return {
          ...prev,
          contentItems: [...remaining, updatedItem],
        };
      });
      if (draggedExisting) {
        logActivity({
          module: "content",
          action: "moved",
          entityTitle: draggedExisting.title,
          entityId: draggedId,
          entryType: "log",
          details: stageChanged ? moveMessage : undefined,
        });
      }
    },
    [
      authorStamp,
      buildActivityEntry,
      commitState,
      isCollaborativeSpace,
      logActivity,
    ]
  );

  const addContentComment = useCallback(
    (itemId: string, text: string) => {
      if (isReadOnlyRef.current) return;
      const clean = sanitizeCommentText(text);
      if (!clean) return;
      const existing = latestStateRef.current.contentItems.find(
        (c) => c.id === itemId
      );
      if (!existing) return;

      const commentEntry = buildActivityEntry("comment", clean);
      const stamp = authorStamp();

      commitState((prev) => ({
        ...prev,
        contentItems: prev.contentItems.map((c) =>
          c.id === itemId
            ? {
                ...c,
                activityHistory: prependActivityHistory(c.activityHistory, [
                  commentEntry,
                ]),
                ...stamp,
              }
            : c
        ),
      }));

      logActivity({
        module: "content",
        action: "commented",
        entityTitle: existing.title,
        entityId: itemId,
        entryType: "comment",
        details: clean,
      });
    },
    [authorStamp, buildActivityEntry, commitState, logActivity]
  );

  const deleteContentItem = useCallback(
    (id: string) => {
      if (isReadOnlyRef.current) return;
      const existing = latestStateRef.current.contentItems.find(
        (c) => c.id === id
      );
      commitState((prev) => ({
        ...prev,
        contentItems: prev.contentItems.filter((c) => c.id !== id),
      }));
      if (existing) {
        logActivity({
          module: "content",
          action: "deleted",
          entityTitle: existing.title,
        });
      }
    },
    [commitState, logActivity]
  );

  // Account & Sandbox actions
  const resetSandbox = useCallback(() => {
    if (!sandboxMode) return;
    const now = new Date();
    setCurrentDate(now);
    setTodayKey(toDateKey(now));
    lastPersistedSeqRef.current = userMutationSeqRef.current;
    setState(createDemoState(now));
    setActiveModuleState("overview");
    setIsSettingsOpen(false);
    setIsAccountModalOpen(false);
    setIsNotificationsModalOpen(false);
    setIsNotificationsAutoPrompt(false);
    setIsTutorialOpen(false);
  }, [sandboxMode]);

  const importBackupState = useCallback(
    async (
      imported: AppState
    ): Promise<{ ok: boolean; error?: string }> => {
      if (sandboxMode || activeTeamIdRef.current || isReadOnlyRef.current) {
        return {
          ok: false,
          error: activeTeamIdRef.current
            ? "Volte ao Meu Espaço para importar um backup."
            : "Importação de backup indisponível no modo demonstração.",
        };
      }

      const nextState: AppState = {
        ...imported,
        profile: {
          ...imported.profile,
          onboardingCompleted: true,
        },
      };

      const storageKey = userId
        ? getUserStorageKey(userId)
        : DEFAULT_STORAGE_KEY;

      syncRequestIdRef.current += 1;
      userMutationSeqRef.current += 1;
      lastPersistedSeqRef.current = userMutationSeqRef.current;
      latestStateRef.current = nextState;

      saveStateForKey(nextState, storageKey);
      setState(nextState);
      setActiveModuleState("overview");

      if (isSupabaseEnabled && userId) {
        cancelPendingCloudSync();
        const synced = await flushCloudSync(userId, nextState);
        if (!synced) {
          return {
            ok: false,
            error:
              "Backup restaurado localmente, mas não foi possível sincronizar com a nuvem agora. Verifique sua conexão.",
          };
        }
      }

      return { ok: true };
    },
    [
      sandboxMode,
      userId,
      isSupabaseEnabled,
      cancelPendingCloudSync,
      flushCloudSync,
    ]
  );

  const resetAccount = useCallback(async () => {
    if (sandboxMode) {
      resetSandbox();
      return;
    }
    if (activeTeamIdRef.current || isReadOnlyRef.current) return;
    const now = new Date();
    const empty = createEmptyState(now);
    if (authDisplayName) {
      empty.profile.name = authDisplayName;
    }
    const storageKey = userId
      ? getUserStorageKey(userId)
      : DEFAULT_STORAGE_KEY;
    clearStateForKey(storageKey);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(
          `cl_tutorial_seen:${userId || "local"}`
        );
      } catch {
        // Ignore storage errors
      }
    }
    setTutorialSeenVersion((v) => v + 1);
    syncRequestIdRef.current += 1;
    if (isSupabaseEnabled && userId) {
      userMutationSeqRef.current += 1;
    } else {
      lastPersistedSeqRef.current = userMutationSeqRef.current;
    }
    markPendingCloudStatus();
    clearPushPromptDismissed();
    try {
      const existingSub = await getCurrentBrowserPushSubscription();
      const endpoint = existingSub?.endpoint ?? null;
      if (endpoint && isSupabaseEnabled && supabase) {
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData.session?.access_token;
        if (accessToken) {
          await fetch("/api/push/subscribe", {
            method: "DELETE",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ endpoint }),
          }).catch(() => {});
        }
      }
      await unsubscribeBrowserPush();
    } catch {
      // Best-effort local push reset
    }
    setPushActiveOnDevice(false);
    setPushPromptResetSeq((prev) => prev + 1);
    setState(empty);
    setActiveModuleState("overview");
    setIsSettingsOpen(false);
    setIsAccountModalOpen(false);
    setIsNotificationsModalOpen(false);
    setIsNotificationsAutoPrompt(false);
    setIsTutorialOpen(false);
  }, [
    sandboxMode,
    resetSandbox,
    authDisplayName,
    isSupabaseEnabled,
    markPendingCloudStatus,
    userId,
  ]);

  const streakStats = useMemo<StreakStats>(() => {
    if (!currentDate) {
      return {
        currentStreak: 0,
        bestStreak: 0,
        average16Weeks: 0,
        average32Weeks: 0,
        averageYear: 0,
      };
    }
    return computeStreaks(state.habits, state.habitLogs, currentDate);
  }, [state.habits, state.habitLogs, currentDate]);

  const value = useMemo<CreativeLifeContextValue>(
    () => ({
      state,
      isHydrated,
      isSandbox: sandboxMode,
      resetSandbox,
      onRequestSignUp,
      syncStatus,
      lastSyncedAt,
      retryCloudSync,
      todayKey,
      currentDate,
      activeModule,
      setActiveModule,
      allowedModules: computeAllowedModules(allowedModulesKey),
      currentActorName: resolvedActorName,
      activeTeams,
      archivedTeams,
      pendingTeamInvites,
      teamsMigrationRequired,
      teamsLoaded,
      refreshTeams,
      activeTeamId,
      activeTeam,
      switchTeam,
      isViewingTeam,
      isTeamArchived,
      activeTeamRole,
      hasAnyTeams,
      evictionNotice,
      clearEvictionNotice,
      emptyTeamDecision,
      clearEmptyTeamDecision,
      createTeamBoard,
      updateTeamBoard,
      deleteTeamBoard,
      inviteTeamMember,
      updateTeamMember,
      removeTeamMember,
      transferTeamOwnership,
      myShares,
      sharedWithMe,
      pendingInvitesForMe,
      sharesLoaded,
      refreshShares,
      activeWorkspaceOwnerId,
      switchWorkspace,
      activeSharedWorkspace,
      isViewingSharedWorkspace,
      activeShareRole,
      isReadOnly,
      hasSharedSpaces,
      hasCollaborators,
      isCollaborativeSpace,
      getParticipantsForModule,
      onlinePeers,
      activityEntries,
      actorDailyCounts,
      activityActors,
      isActivityLoading,
      refreshActivity,
      isShareModalOpen,
      setIsShareModalOpen,
      isSettingsOpen,
      setIsSettingsOpen,
      isAccountModalOpen,
      setIsAccountModalOpen,
      isNotificationsModalOpen,
      isNotificationsAutoPrompt,
      openNotificationsModal,
      closeNotificationsModal,
      isTutorialOpen,
      setIsTutorialOpen,
      hasSeenTutorial,
      markTutorialSeen,
      pushActiveOnDevice,
      setPushActiveOnDevice,
      pushPromptResetSeq,
      googleCalendarSyncEnabled,
      setGoogleCalendarSyncEnabled,
      applyGoogleEventIds,
      flushCloudWorkspaceNow,
      syncGoogleCalendarNow,
      streakStats,
      activeWaterHabit,
      completeOnboarding,
      updateProfile,
      toggleModule,
      addTask,
      updateTask,
      toggleTask,
      addTaskComment,
      deleteTask,
      rolloverPendingTasksToTomorrow,
      addTaskCategory,
      updateTaskCategory,
      deleteTaskCategory,
      addRoutineBlock,
      updateRoutineBlock,
      deleteRoutineBlock,
      toggleRoutineBlockForDate,
      addHabit,
      updateHabit,
      toggleHabitHidden,
      deleteHabit,
      toggleBooleanHabit,
      setHabitValue,
      addHabitValue,
      getWaterTodayMl,
      addWaterMl,
      addGoalCategory,
      updateGoalCategory,
      deleteGoalCategory,
      addGoal,
      updateGoal,
      deleteGoal,
      toggleGoalMilestone,
      addBook,
      updateBook,
      deleteBook,
      addQuote,
      deleteQuote,
      addNote,
      updateNote,
      togglePinNote,
      deleteNote,
      addContentItem,
      updateContentItem,
      moveContentStage,
      reorderContentItem,
      addContentComment,
      deleteContentItem,
      importBackupState,
      resetAccount,
    }),
    [
      state,
      isHydrated,
      sandboxMode,
      resetSandbox,
      onRequestSignUp,
      syncStatus,
      lastSyncedAt,
      retryCloudSync,
      todayKey,
      currentDate,
      activeModule,
      setActiveModule,
      allowedModulesKey,
      resolvedActorName,
      activeTeams,
      archivedTeams,
      pendingTeamInvites,
      teamsMigrationRequired,
      teamsLoaded,
      refreshTeams,
      activeTeamId,
      activeTeam,
      switchTeam,
      isViewingTeam,
      isTeamArchived,
      activeTeamRole,
      hasAnyTeams,
      evictionNotice,
      clearEvictionNotice,
      emptyTeamDecision,
      clearEmptyTeamDecision,
      createTeamBoard,
      updateTeamBoard,
      deleteTeamBoard,
      inviteTeamMember,
      updateTeamMember,
      removeTeamMember,
      transferTeamOwnership,
      myShares,
      sharedWithMe,
      pendingInvitesForMe,
      sharesLoaded,
      refreshShares,
      activeWorkspaceOwnerId,
      switchWorkspace,
      activeSharedWorkspace,
      isViewingSharedWorkspace,
      activeShareRole,
      isReadOnly,
      hasSharedSpaces,
      hasCollaborators,
      isCollaborativeSpace,
      getParticipantsForModule,
      onlinePeers,
      activityEntries,
      actorDailyCounts,
      activityActors,
      isActivityLoading,
      refreshActivity,
      isShareModalOpen,
      isSettingsOpen,
      isAccountModalOpen,
      isNotificationsModalOpen,
      isNotificationsAutoPrompt,
      openNotificationsModal,
      closeNotificationsModal,
      isTutorialOpen,
      hasSeenTutorial,
      markTutorialSeen,
      pushActiveOnDevice,
      pushPromptResetSeq,
      googleCalendarSyncEnabled,
      applyGoogleEventIds,
      flushCloudWorkspaceNow,
      syncGoogleCalendarNow,
      streakStats,
      activeWaterHabit,
      completeOnboarding,
      updateProfile,
      toggleModule,
      addTask,
      updateTask,
      toggleTask,
      addTaskComment,
      deleteTask,
      rolloverPendingTasksToTomorrow,
      addTaskCategory,
      updateTaskCategory,
      deleteTaskCategory,
      addRoutineBlock,
      updateRoutineBlock,
      deleteRoutineBlock,
      toggleRoutineBlockForDate,
      addHabit,
      updateHabit,
      toggleHabitHidden,
      deleteHabit,
      toggleBooleanHabit,
      setHabitValue,
      addHabitValue,
      getWaterTodayMl,
      addWaterMl,
      addGoalCategory,
      updateGoalCategory,
      deleteGoalCategory,
      addGoal,
      updateGoal,
      deleteGoal,
      toggleGoalMilestone,
      addBook,
      updateBook,
      deleteBook,
      addQuote,
      deleteQuote,
      addNote,
      updateNote,
      togglePinNote,
      deleteNote,
      addContentItem,
      updateContentItem,
      moveContentStage,
      reorderContentItem,
      addContentComment,
      deleteContentItem,
      importBackupState,
      resetAccount,
    ]
  );

  return (
    <CreativeLifeContext.Provider value={value}>
      {children}
    </CreativeLifeContext.Provider>
  );
}

export function useCreativeLife(): CreativeLifeContextValue {
  const ctx = useContext(CreativeLifeContext);
  if (!ctx) {
    throw new Error(
      "useCreativeLife must be used inside a CreativeLifeProvider."
    );
  }
  return ctx;
}
