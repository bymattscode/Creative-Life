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
  clearStateForKey,
  createDemoState,
  createEmptyState,
  createInitialStateFromOnboarding,
  DEFAULT_STORAGE_KEY,
  fetchCloudWorkspace,
  getUserStorageKey,
  loadStateForKey,
  saveStateForKey,
  upsertCloudWorkspace,
  type AppState,
  type BookItem,
  type BookQuote,
  type ContentItem,
  type ContentStage,
  type Goal2027,
  type GoalCategoryColor,
  type GoalCategoryItem,
  type HabitDefinition,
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
  }) => void;
  updateTask: (
    taskId: string,
    patch: Partial<Omit<TaskItem, "id" | "createdAt">>
  ) => void;
  toggleTask: (taskId: string, dateKey?: string) => void;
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
  const userId = sandboxMode ? null : (auth.user?.id ?? null);

  const targetHydrationKey = sandboxMode
    ? "sandbox"
    : isSupabaseEnabled
      ? isAuthLoading
        ? null
        : (userId ?? "signed-out")
      : "local";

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

  const userMutationSeqRef = useRef(0);
  const lastPersistedSeqRef = useRef(0);
  const isDirtyRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const latestStateRef = useRef<AppState>(state);
  const lastCloudUpdatedAtRef = useRef<string | null>(null);
  const activeUserIdRef = useRef<string | null>(userId);
  const syncRequestIdRef = useRef(0);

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
    async (targetUserId: string, snapshot: AppState): Promise<boolean> => {
      if (sandboxMode || !isSupabaseEnabled || !targetUserId) return false;

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        isDirtyRef.current = true;
        setSyncStatus("offline");
        return false;
      }

      const requestId = ++syncRequestIdRef.current;
      setSyncStatus("saving");

      const result = await upsertCloudWorkspace(targetUserId, snapshot);

      if (
        activeUserIdRef.current !== targetUserId ||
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
    return flushCloudSync(userId, latestStateRef.current);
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
        if (authDisplayName) {
          fresh.profile.name = authDisplayName;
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
      if (!cached && authDisplayName) {
        fallbackState.profile.name = authDisplayName;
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
    authDisplayName,
    cancelPendingCloudSync,
  ]);

  // Persist immediately to localStorage + 800ms debounced cloud upsert
  useEffect(() => {
    if (sandboxMode) return;
    if (!isHydrated || userMutationSeqRef.current <= lastPersistedSeqRef.current) {
      return;
    }
    if (isSupabaseEnabled && !userId) return;

    lastPersistedSeqRef.current = userMutationSeqRef.current;

    const storageKey = userId
      ? getUserStorageKey(userId)
      : DEFAULT_STORAGE_KEY;
    saveStateForKey(state, storageKey);

    if (!isSupabaseEnabled || !userId) return;

    isDirtyRef.current = true;
    cancelPendingCloudSync();

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void flushCloudSync(userId, latestStateRef.current);
    }, 800);

    return () => {
      cancelPendingCloudSync();
    };
  }, [
    sandboxMode,
    state,
    isHydrated,
    isSupabaseEnabled,
    userId,
    cancelPendingCloudSync,
    flushCloudSync,
  ]);

  // Automatic retry on network reconnection
  useEffect(() => {
    if (sandboxMode || !isHydrated || !isSupabaseEnabled || !userId) return;

    const handleOffline = () => {
      setSyncStatus("offline");
    };

    const handleOnline = () => {
      if (isDirtyRef.current) {
        cancelPendingCloudSync();
        void flushCloudSync(userId, latestStateRef.current);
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

      void fetchCloudWorkspace(userId).then((cloud) => {
        if (
          syncRequestIdRef.current !== mutationSeq ||
          activeUserIdRef.current !== userId ||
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

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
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

    if (sandboxMode || !isHydrated || !isSupabaseEnabled || !userId || !supabase) {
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
      syncRequestIdRef.current += 1;
      userMutationSeqRef.current += 1;
      markPendingCloudStatus();
      setState((prev) => updater(prev));
    },
    [markPendingCloudStatus]
  );

  const activeModule = useMemo<ModuleId>(() => {
    if (
      activeModuleState === "overview" ||
      state.profile.enabledModules.includes(activeModuleState)
    ) {
      return activeModuleState;
    }
    return "overview";
  }, [activeModuleState, state.profile.enabledModules]);

  const setActiveModule = useCallback(
    (moduleId: ModuleId) => {
      if (
        moduleId === "overview" ||
        state.profile.enabledModules.includes(moduleId)
      ) {
        setActiveModuleState(moduleId);
      } else {
        setActiveModuleState("overview");
      }
    },
    [state.profile.enabledModules]
  );

  const retryCloudSync = useCallback(async () => {
    if (sandboxMode || !isSupabaseEnabled || !userId) return;
    cancelPendingCloudSync();
    await flushCloudSync(userId, latestStateRef.current);
  }, [sandboxMode, isSupabaseEnabled, userId, cancelPendingCloudSync, flushCloudSync]);

  const completeOnboarding = useCallback(
    (payload: OnboardingPayload) => {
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
    }) => {
      const trimmed = input.title.trim();
      if (!trimmed) return;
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
      };
      const hadZeroTasksBefore = latestStateRef.current.tasks.length === 0;

      commitState((prev) => ({
        ...prev,
        tasks: [newTask, ...prev.tasks],
      }));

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
    [activeModuleState, commitState, sandboxMode, userId]
  );

  const updateTask = useCallback(
    (taskId: string, patch: Partial<Omit<TaskItem, "id" | "createdAt">>) => {
      commitState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId ? { ...t, ...patch } : t
        ),
      }));
    },
    [commitState]
  );

  const toggleTask = useCallback(
    (taskId: string, dateKey?: string) => {
      const targetKey = dateKey ?? todayKey;
      commitState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          if (t.recurrence && t.recurrence.type !== "none") {
            const dates = t.completedDates ?? [];
            const exists = dates.includes(targetKey);
            return {
              ...t,
              completedDates: exists
                ? dates.filter((d) => d !== targetKey)
                : [...dates, targetKey],
            };
          }
          return { ...t, completed: !t.completed };
        }),
      }));
    },
    [commitState, todayKey]
  );

  const deleteTask = useCallback(
    (taskId: string) => {
      commitState((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
      }));
    },
    [commitState]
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
      const created: HabitDefinition = {
        ...habit,
        id: createId("habit"),
      };
      commitState((prev) => ({
        ...prev,
        habits: [...prev.habits, created],
      }));
    },
    [commitState]
  );

  const updateHabit = useCallback(
    (id: string, patch: Partial<Omit<HabitDefinition, "id">>) => {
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
    },
    [commitState]
  );

  const toggleHabitHidden = useCallback(
    (id: string) => {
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
      commitState((prev) => ({
        ...prev,
        habits: prev.habits.filter((h) => h.id !== id),
      }));
    },
    [commitState]
  );

  const toggleBooleanHabit = useCallback(
    (habitId: string, dateKey: string) => {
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

      if (!sandboxMode && completing) {
        trackEvent("habit_completed", { habit_kind: "boolean" });
      }
    },
    [commitState, sandboxMode]
  );

  const setHabitValue = useCallback(
    (habitId: string, dateKey: string, value: number) => {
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

      if (!sandboxMode && completing) {
        trackEvent("habit_completed", {
          habit_kind: targetHabit?.kind ?? "quantitative",
        });
      }
    },
    [commitState, sandboxMode]
  );

  const addHabitValue = useCallback(
    (habitId: string, dateKey: string, delta: number) => {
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

      if (!sandboxMode && completing) {
        trackEvent("habit_completed", {
          habit_kind: targetHabit?.kind ?? "quantitative",
        });
      }
    },
    [commitState, sandboxMode]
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
      const created: Goal2027 = {
        ...goal,
        id: createId("goal"),
        progress: Math.max(0, Math.min(100, Math.round(goal.progress))),
        createdAt: new Date().toISOString(),
      };
      commitState((prev) => ({
        ...prev,
        goals: [created, ...prev.goals],
      }));

      if (!sandboxMode) {
        trackEvent("goal_created", {
          area: goal.area,
          horizon: goal.horizon ?? "custom",
        });
      }
    },
    [commitState, sandboxMode]
  );

  const updateGoal = useCallback(
    (id: string, patch: Partial<Omit<Goal2027, "id" | "createdAt">>) => {
      commitState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== id) return g;
          const nextProgress =
            patch.progress !== undefined
              ? Math.max(0, Math.min(100, Math.round(patch.progress)))
              : g.progress;
          return { ...g, ...patch, progress: nextProgress };
        }),
      }));
    },
    [commitState]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== id),
      }));
    },
    [commitState]
  );

  const toggleGoalMilestone = useCallback(
    (goalId: string, milestoneId: string) => {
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
          };
        }),
      }));
    },
    [commitState]
  );

  // Books & Quotes
  const addBook = useCallback(
    (book: Omit<BookItem, "id">) => {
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
    },
    [commitState]
  );

  const updateBook = useCallback(
    (id: string, patch: Partial<Omit<BookItem, "id">>) => {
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
    },
    [commitState, todayKey]
  );

  const deleteBook = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        books: prev.books.filter((b) => b.id !== id),
      }));
    },
    [commitState]
  );

  const addQuote = useCallback(
    (quote: Omit<BookQuote, "id" | "createdAt">) => {
      const created: BookQuote = {
        ...quote,
        id: createId("quote"),
        createdAt: new Date().toISOString(),
      };
      commitState((prev) => ({
        ...prev,
        quotes: [created, ...prev.quotes],
      }));
    },
    [commitState]
  );

  const deleteQuote = useCallback(
    (id: string) => {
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
      };
      commitState((prev) => ({
        ...prev,
        notes: [created, ...prev.notes],
      }));
      return created;
    },
    [commitState]
  );

  const updateNote = useCallback(
    (id: string, patch: Partial<Omit<NoteItem, "id" | "createdAt">>) => {
      commitState((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === id
            ? { ...n, ...patch, updatedAt: new Date().toISOString() }
            : n
        ),
      }));
    },
    [commitState]
  );

  const togglePinNote = useCallback(
    (id: string) => {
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
      commitState((prev) => ({
        ...prev,
        notes: prev.notes.filter((n) => n.id !== id),
      }));
    },
    [commitState]
  );

  // Content (Social Media Studio)
  const addContentItem = useCallback(
    (
      item: Omit<ContentItem, "id" | "createdAt" | "platform"> & {
        platform?: SocialPlatform;
      }
    ) => {
      const created: ContentItem = {
        ...item,
        platform: item.platform ?? "instagram",
        id: createId("content"),
        createdAt: new Date().toISOString(),
      };
      commitState((prev) => ({
        ...prev,
        contentItems: [created, ...prev.contentItems],
      }));
    },
    [commitState]
  );

  const updateContentItem = useCallback(
    (id: string, patch: Partial<Omit<ContentItem, "id" | "createdAt">>) => {
      commitState((prev) => ({
        ...prev,
        contentItems: prev.contentItems.map((c) =>
          c.id === id ? { ...c, ...patch } : c
        ),
      }));
    },
    [commitState]
  );

  const moveContentStage = useCallback(
    (id: string, stage: ContentStage) => {
      commitState((prev) => ({
        ...prev,
        contentItems: prev.contentItems.map((c) =>
          c.id === id ? { ...c, stage } : c
        ),
      }));
    },
    [commitState]
  );

  const reorderContentItem = useCallback(
    (
      draggedId: string,
      targetStage: ContentStage,
      beforeItemId?: string | null
    ) => {
      commitState((prev) => {
        const dragged = prev.contentItems.find((c) => c.id === draggedId);
        if (!dragged) return prev;
        if (beforeItemId && beforeItemId === draggedId) return prev;

        const updatedItem: ContentItem = { ...dragged, stage: targetStage };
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
    },
    [commitState]
  );

  const deleteContentItem = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        contentItems: prev.contentItems.filter((c) => c.id !== id),
      }));
    },
    [commitState]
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
      if (sandboxMode) {
        return {
          ok: false,
          error: "Importação de backup indisponível no modo demonstração.",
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
