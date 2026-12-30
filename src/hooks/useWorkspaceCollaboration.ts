"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { getBrowserTimezone } from "@/lib/push/client";
import type { ModuleId } from "@/lib/storage";
import {
  ACTIVE_WORKSPACE_OWNER_KEY,
  SHAREABLE_MODULES,
  type ActivityAction,
  type ActivityLogEntry,
  type ActivitySummaryResponse,
  type ActorSummary,
  type OnlinePeer,
  type PendingInviteForMe,
  type ShareableModuleId,
  type SharedWorkspaceSummary,
  type WorkspaceParticipant,
  type WorkspaceShareItem,
} from "@/lib/collaboration/types";

function computeInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return "CR";
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export interface LogActivityInput {
  module: ShareableModuleId | "workspace";
  action: ActivityAction;
  entityTitle: string;
  entityId?: string;
  entryType?: "log" | "comment";
  details?: string;
  coalesceKey?: string;
}

interface UseWorkspaceCollaborationParams {
  sandboxMode: boolean;
  isSupabaseEnabled: boolean;
  userId: string | null;
  profileName: string;
  authActorName: string | null;
  activeModule: ModuleId;
  onRemoteWorkspaceUpdate: (ownerId: string, remoteActorId?: string) => void;
}

export interface WorkspaceCollaborationState {
  resolvedActorName: string;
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
  getParticipantsForModule: (moduleId: ShareableModuleId) => WorkspaceParticipant[];
  effectiveWorkspaceOwnerId: string | null;
  onlinePeers: OnlinePeer[];
  activityEntries: ActivityLogEntry[];
  actorDailyCounts: Record<string, Record<string, number>>;
  activityActors: ActorSummary[];
  isActivityLoading: boolean;
  refreshActivity: () => Promise<void>;
  logActivity: (input: LogActivityInput) => void;
  broadcastWorkspaceUpdated: (ownerId: string) => void;
}

async function getFreshAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token ?? null;
  } catch {
    return null;
  }
}

export function useWorkspaceCollaboration({
  sandboxMode,
  isSupabaseEnabled,
  userId,
  profileName,
  authActorName,
  activeModule,
  onRemoteWorkspaceUpdate,
}: UseWorkspaceCollaborationParams): WorkspaceCollaborationState {
  const [myShares, setMyShares] = useState<WorkspaceShareItem[]>([]);
  const [sharedWithMe, setSharedWithMe] = useState<SharedWorkspaceSummary[]>(
    []
  );
  const [pendingInvitesForMe, setPendingInvitesForMe] = useState<
    PendingInviteForMe[]
  >([]);
  const [myRealtimeTopic, setMyRealtimeTopic] = useState<string | null>(null);
  const [sharesLoaded, setSharesLoaded] = useState(false);

  const [activeWorkspaceOwnerId, setActiveWorkspaceOwnerId] = useState<
    string | null
  >(null);
  const [onlinePeers, setOnlinePeers] = useState<OnlinePeer[]>([]);

  const [activityEntries, setActivityEntries] = useState<ActivityLogEntry[]>(
    []
  );
  const [actorDailyCounts, setActorDailyCounts] = useState<
    Record<string, Record<string, number>>
  >({});
  const [activityActors, setActivityActors] = useState<ActorSummary[]>([]);
  const [isActivityLoading, setIsActivityLoading] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const channelSubscribedRef = useRef(false);
  const activeModuleRef = useRef<ModuleId>(activeModule);
  const actorNameRef = useRef<string>(authActorName || profileName || "Criador");
  const onRemoteUpdateRef = useRef(onRemoteWorkspaceUpdate);
  const activityRefreshTimerRef = useRef<number | null>(null);
  const coalesceTimersRef = useRef<Map<string, number>>(new Map());
  const activeUserIdRef = useRef<string | null>(userId);

  useEffect(() => {
    activeModuleRef.current = activeModule;
  }, [activeModule]);

  useEffect(() => {
    onRemoteUpdateRef.current = onRemoteWorkspaceUpdate;
  }, [onRemoteWorkspaceUpdate]);

  useEffect(() => {
    activeUserIdRef.current = userId;
  }, [userId]);

  const persistActiveWorkspace = useCallback((ownerId: string | null) => {
    if (typeof window === "undefined") return;
    try {
      if (ownerId) {
        window.sessionStorage.setItem(ACTIVE_WORKSPACE_OWNER_KEY, ownerId);
      } else {
        window.sessionStorage.removeItem(ACTIVE_WORKSPACE_OWNER_KEY);
      }
      window.localStorage.removeItem(ACTIVE_WORKSPACE_OWNER_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const switchWorkspace = useCallback(
    (ownerId: string | null) => {
      const normalized = ownerId && ownerId !== userId ? ownerId : null;
      setActiveWorkspaceOwnerId(normalized);
      persistActiveWorkspace(normalized);
    },
    [persistActiveWorkspace, userId]
  );

  // Restore initial workspace from ?workspace=<ownerId> or sessionStorage
  useEffect(() => {
    if (sandboxMode || !isSupabaseEnabled || !userId) {
      let cancelled = false;
      void Promise.resolve().then(() => {
        if (!cancelled) {
          setActiveWorkspaceOwnerId(null);
          setMyShares([]);
          setSharedWithMe([]);
          setPendingInvitesForMe([]);
          setMyRealtimeTopic(null);
          setSharesLoaded(false);
          setOnlinePeers([]);
          setActivityEntries([]);
          setActorDailyCounts({});
          setActivityActors([]);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    if (typeof window === "undefined") return;
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const url = new URL(window.location.href);
        const queryOwner = url.searchParams.get("workspace")?.trim() || null;
        if (queryOwner) {
          url.searchParams.delete("workspace");
          const clean = `${url.pathname}${url.search}${url.hash}`;
          window.history.replaceState({}, "", clean || "/");
        }

        const storedSession =
          window.sessionStorage.getItem(ACTIVE_WORKSPACE_OWNER_KEY)?.trim() ||
          null;
        const storedLocal =
          window.localStorage.getItem(ACTIVE_WORKSPACE_OWNER_KEY)?.trim() ||
          null;

        const candidate = queryOwner ?? storedSession ?? storedLocal;
        if (candidate && candidate !== userId) {
          setActiveWorkspaceOwnerId(candidate);
          persistActiveWorkspace(candidate);
        }
      } catch {
        // Ignore URL/storage errors
      }
    });

    return () => {
      cancelled = true;
    };
  }, [sandboxMode, isSupabaseEnabled, userId, persistActiveWorkspace]);

  const refreshShares = useCallback(async () => {
    if (sandboxMode || !isSupabaseEnabled || !userId) return;
    const token = await getFreshAccessToken();
    if (!token || activeUserIdRef.current !== userId) return;

    try {
      const res = await fetch("/api/shares", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok || activeUserIdRef.current !== userId) return;
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        myShares?: WorkspaceShareItem[];
        sharedWithMe?: SharedWorkspaceSummary[];
        pendingInvitesForMe?: PendingInviteForMe[];
        myRealtimeTopic?: string | null;
      } | null;
      if (!payload?.ok || activeUserIdRef.current !== userId) return;

      const nextMyShares = Array.isArray(payload.myShares)
        ? payload.myShares
        : [];
      const nextSharedWithMe = Array.isArray(payload.sharedWithMe)
        ? payload.sharedWithMe
        : [];
      const nextPending = Array.isArray(payload.pendingInvitesForMe)
        ? payload.pendingInvitesForMe
        : [];

      setMyShares(nextMyShares);
      setSharedWithMe(nextSharedWithMe);
      setPendingInvitesForMe(nextPending);
      setMyRealtimeTopic(
        typeof payload.myRealtimeTopic === "string" &&
          payload.myRealtimeTopic.trim()
          ? payload.myRealtimeTopic.trim()
          : null
      );
      setSharesLoaded(true);

      setActiveWorkspaceOwnerId((currentOwnerId) => {
        if (
          currentOwnerId &&
          !nextSharedWithMe.some((s) => s.ownerId === currentOwnerId)
        ) {
          persistActiveWorkspace(null);
          return null;
        }
        return currentOwnerId;
      });
    } catch {
      // Keep previous share state on transient errors
    }
  }, [sandboxMode, isSupabaseEnabled, userId, persistActiveWorkspace]);

  // Initial share load when signed in
  useEffect(() => {
    if (sandboxMode || !isSupabaseEnabled || !userId) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void refreshShares();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [sandboxMode, isSupabaseEnabled, userId, refreshShares]);

  const activeSharedWorkspace = useMemo<SharedWorkspaceSummary | null>(() => {
    if (!activeWorkspaceOwnerId) return null;
    return (
      sharedWithMe.find((item) => item.ownerId === activeWorkspaceOwnerId) ??
      null
    );
  }, [activeWorkspaceOwnerId, sharedWithMe]);

  const isViewingSharedWorkspace = Boolean(activeSharedWorkspace);

  const resolvedActorName = useMemo(() => {
    if (sandboxMode) {
      return profileName.trim() || "Creativo";
    }
    const cleanAuth = authActorName?.trim() || "";
    if (isViewingSharedWorkspace) {
      return cleanAuth || "Colaborador";
    }
    const cleanProfile = profileName.trim();
    const isPlaceholder =
      !cleanProfile || cleanProfile === "Creativo" || cleanProfile === "Criador";
    if (!isPlaceholder) return cleanProfile;
    return cleanAuth || cleanProfile || "Criador";
  }, [sandboxMode, isViewingSharedWorkspace, profileName, authActorName]);

  useEffect(() => {
    actorNameRef.current = resolvedActorName;
  }, [resolvedActorName]);

  const activeShareRole: "owner" | "editor" | "viewer" = activeSharedWorkspace
    ? activeSharedWorkspace.role
    : "owner";

  const isReadOnly = activeShareRole === "viewer";

  const hasSharedSpaces = sharedWithMe.length > 0;

  const hasCollaborators = useMemo(() => {
    if (sandboxMode || !isSupabaseEnabled || !userId) return false;
    if (isViewingSharedWorkspace) return true;
    return myShares.some((share) => share.status === "accepted");
  }, [
    sandboxMode,
    isSupabaseEnabled,
    userId,
    isViewingSharedWorkspace,
    myShares,
  ]);

  const isCollaborativeSpace = hasCollaborators;

  const getParticipantsForModule = useCallback(
    (moduleId: ShareableModuleId): WorkspaceParticipant[] => {
      if (!isCollaborativeSpace || !userId) {
        return [];
      }

      if (activeSharedWorkspace) {
        const serverParticipants = activeSharedWorkspace.participants ?? [];
        if (serverParticipants.length > 0) {
          const seen = new Set<string>();
          const filtered: WorkspaceParticipant[] = [];
          for (const participant of serverParticipants) {
            if (!participant.id || seen.has(participant.id)) continue;
            if (
              participant.role === "owner" ||
              participant.allowedModules.includes(moduleId)
            ) {
              seen.add(participant.id);
              filtered.push(participant);
            }
          }
          if (filtered.length > 0) {
            return filtered;
          }
        }

        const fallbackList: WorkspaceParticipant[] = [
          {
            id: activeSharedWorkspace.ownerId,
            name: activeSharedWorkspace.ownerName,
            initials: computeInitials(activeSharedWorkspace.ownerName),
            role: "owner",
            allowedModules: [...SHAREABLE_MODULES],
          },
        ];

        if (
          activeSharedWorkspace.ownerId !== userId &&
          activeSharedWorkspace.allowedModules.includes(moduleId)
        ) {
          fallbackList.push({
            id: userId,
            name: resolvedActorName,
            initials: computeInitials(resolvedActorName),
            role: activeSharedWorkspace.role,
            allowedModules: [...activeSharedWorkspace.allowedModules],
          });
        }

        return fallbackList;
      }

      // Owner's own collaborative space
      const participants: WorkspaceParticipant[] = [
        {
          id: userId,
          name: resolvedActorName,
          initials: computeInitials(resolvedActorName),
          role: "owner",
          allowedModules: [...SHAREABLE_MODULES],
        },
      ];
      const seen = new Set<string>([userId]);

      for (const share of myShares) {
        if (share.status !== "accepted") continue;
        const memberId = share.memberId?.trim() ?? "";
        if (!memberId || seen.has(memberId)) continue;
        if (!share.allowedModules.includes(moduleId)) continue;

        seen.add(memberId);
        const name =
          share.memberName?.trim() ||
          share.memberEmail?.trim() ||
          "Colaborador";
        participants.push({
          id: memberId,
          name,
          initials: computeInitials(name),
          role: share.role,
          allowedModules: [...share.allowedModules],
        });
      }

      return participants;
    },
    [
      isCollaborativeSpace,
      userId,
      activeSharedWorkspace,
      resolvedActorName,
      myShares,
    ]
  );

  const effectiveWorkspaceOwnerId = activeSharedWorkspace
    ? activeSharedWorkspace.ownerId
    : userId;

  const activeRealtimeTopic = activeSharedWorkspace
    ? (activeSharedWorkspace.realtimeTopic ?? null)
    : hasCollaborators
      ? myRealtimeTopic
      : null;

  // Owner Presence privacy: never announce private modules not shared with any accepted collaborator
  const advertisedPresenceModule = useMemo<ModuleId>(() => {
    if (isViewingSharedWorkspace) {
      return activeModule;
    }
    const sharedModules = new Set<string>();
    for (const share of myShares) {
      if (share.status === "accepted") {
        for (const mod of share.allowedModules) {
          sharedModules.add(mod);
        }
      }
    }
    return sharedModules.has(activeModule) ? activeModule : "overview";
  }, [isViewingSharedWorkspace, myShares, activeModule]);

  useEffect(() => {
    activeModuleRef.current = advertisedPresenceModule;
  }, [advertisedPresenceModule]);

  const refreshActivity = useCallback(async () => {
    if (
      sandboxMode ||
      !isSupabaseEnabled ||
      !userId ||
      !hasCollaborators ||
      !effectiveWorkspaceOwnerId
    ) {
      return;
    }

    const token = await getFreshAccessToken();
    if (!token || activeUserIdRef.current !== userId) return;

    setIsActivityLoading(true);
    try {
      const tz = getBrowserTimezone();
      const res = await fetch(
        `/api/workspace/activity?ownerId=${encodeURIComponent(effectiveWorkspaceOwnerId)}&tz=${encodeURIComponent(tz)}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }
      );
      if (!res.ok || activeUserIdRef.current !== userId) return;
      const data = (await res
        .json()
        .catch(() => null)) as ActivitySummaryResponse | null;
      if (!data?.ok || activeUserIdRef.current !== userId) return;

      setActivityEntries(Array.isArray(data.entries) ? data.entries : []);
      setActorDailyCounts(
        data.actorDailyCounts && typeof data.actorDailyCounts === "object"
          ? data.actorDailyCounts
          : {}
      );
      setActivityActors(Array.isArray(data.actors) ? data.actors : []);
    } catch {
      // Ignore transient network errors
    } finally {
      if (activeUserIdRef.current === userId) {
        setIsActivityLoading(false);
      }
    }
  }, [
    sandboxMode,
    isSupabaseEnabled,
    userId,
    hasCollaborators,
    effectiveWorkspaceOwnerId,
  ]);

  // Load activity log when collaborating
  useEffect(() => {
    if (!hasCollaborators || !effectiveWorkspaceOwnerId || !userId) {
      let cancelled = false;
      void Promise.resolve().then(() => {
        if (!cancelled) {
          setActivityEntries([]);
          setActorDailyCounts({});
          setActivityActors([]);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void refreshActivity();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [hasCollaborators, effectiveWorkspaceOwnerId, userId, refreshActivity]);

  const scheduleActivityRefresh = useCallback(() => {
    if (typeof window === "undefined") return;
    if (activityRefreshTimerRef.current !== null) {
      window.clearTimeout(activityRefreshTimerRef.current);
    }
    activityRefreshTimerRef.current = window.setTimeout(() => {
      activityRefreshTimerRef.current = null;
      void refreshActivity();
    }, 500);
  }, [refreshActivity]);

  // Cleanup timers on unmount
  useEffect(() => {
    const timersMap = coalesceTimersRef.current;
    return () => {
      if (activityRefreshTimerRef.current !== null) {
        window.clearTimeout(activityRefreshTimerRef.current);
      }
      for (const timerId of timersMap.values()) {
        window.clearTimeout(timerId);
      }
      timersMap.clear();
    };
  }, []);

  const sendActivityPost = useCallback(
    async (
      ownerId: string,
      payload: Omit<LogActivityInput, "coalesceKey">
    ) => {
      const token = await getFreshAccessToken();
      if (!token) return;
      try {
        const res = await fetch("/api/workspace/activity", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            ownerId,
            module: payload.module,
            action: payload.action,
            entityTitle: payload.entityTitle.slice(0, 120),
            ...(payload.entityId
              ? { entityId: payload.entityId.slice(0, 80) }
              : {}),
            ...(payload.entryType ? { entryType: payload.entryType } : {}),
            ...(payload.details
              ? { details: payload.details.slice(0, 500) }
              : {}),
          }),
        });
        if (res.ok) {
          scheduleActivityRefresh();
        }
      } catch {
        // Fire-and-forget safe
      }
    },
    [scheduleActivityRefresh]
  );

  const logActivity = useCallback(
    (input: LogActivityInput) => {
      if (
        sandboxMode ||
        !isSupabaseEnabled ||
        !hasCollaborators ||
        isReadOnly ||
        !userId ||
        !effectiveWorkspaceOwnerId
      ) {
        return;
      }

      const targetOwnerId = effectiveWorkspaceOwnerId;
      const cleanTitle = input.entityTitle.trim().slice(0, 120) || "Item";

      if (input.coalesceKey && typeof window !== "undefined") {
        const key = `${targetOwnerId}:${input.coalesceKey}`;
        const existing = coalesceTimersRef.current.get(key);
        if (existing !== undefined) {
          window.clearTimeout(existing);
        }
        const timerId = window.setTimeout(() => {
          coalesceTimersRef.current.delete(key);
          void sendActivityPost(targetOwnerId, {
            module: input.module,
            action: input.action,
            entityTitle: cleanTitle,
            entityId: input.entityId,
            entryType: input.entryType,
            details: input.details,
          });
        }, 4000);
        coalesceTimersRef.current.set(key, timerId);
        return;
      }

      void sendActivityPost(targetOwnerId, {
        module: input.module,
        action: input.action,
        entityTitle: cleanTitle,
        entityId: input.entityId,
        entryType: input.entryType,
        details: input.details,
      });
    },
    [
      sandboxMode,
      isSupabaseEnabled,
      hasCollaborators,
      isReadOnly,
      userId,
      effectiveWorkspaceOwnerId,
      sendActivityPost,
    ]
  );

  const broadcastWorkspaceUpdated = useCallback(
    (ownerId: string) => {
      if (!channelRef.current || !channelSubscribedRef.current || !userId) {
        return;
      }
      try {
        void channelRef.current.send({
          type: "broadcast",
          event: "workspace_updated",
          payload: {
            ownerId,
            actorId: userId,
            at: Date.now(),
          },
        });
      } catch {
        // Ignore transient Realtime send errors
      }
    },
    [userId]
  );

  // Supabase Realtime: Presence + Broadcast + postgres_changes (ONLY when hasCollaborators && rotated topic)
  useEffect(() => {
    if (
      sandboxMode ||
      !isSupabaseEnabled ||
      !supabase ||
      !userId ||
      !effectiveWorkspaceOwnerId ||
      !hasCollaborators ||
      !activeRealtimeTopic
    ) {
      let cancelled = false;
      void Promise.resolve().then(() => {
        if (!cancelled) {
          setOnlinePeers([]);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    const client = supabase;
    const ownerRoomId = effectiveWorkspaceOwnerId;
    const channelName = activeRealtimeTopic;

    const channel = client.channel(channelName, {
      config: {
        presence: { key: userId },
        broadcast: { self: false },
      },
    });

    channelRef.current = channel;
    channelSubscribedRef.current = false;

    const syncPresencePeers = () => {
      const state = channel.presenceState<Record<string, unknown>>();
      const byUserId = new Map<string, { peer: OnlinePeer; updatedAt: number }>();

      for (const metas of Object.values(state)) {
        if (!Array.isArray(metas)) continue;
        for (const meta of metas) {
          const peerId =
            typeof meta.userId === "string" ? meta.userId.trim() : "";
          if (!peerId || peerId === userId) continue;

          const name =
            typeof meta.name === "string" && meta.name.trim()
              ? meta.name.trim()
              : "Colaborador";
          const initials =
            typeof meta.initials === "string" && meta.initials.trim()
              ? meta.initials.trim().slice(0, 2).toUpperCase()
              : computeInitials(name);
          const activeMod =
            typeof meta.activeModule === "string" && meta.activeModule.trim()
              ? meta.activeModule.trim()
              : typeof meta.module === "string" && meta.module.trim()
                ? meta.module.trim()
                : "overview";
          const updatedAt =
            typeof meta.updatedAt === "number" ? meta.updatedAt : Date.now();

          const existing = byUserId.get(peerId);
          if (!existing || updatedAt >= existing.updatedAt) {
            byUserId.set(peerId, {
              updatedAt,
              peer: {
                userId: peerId,
                name,
                initials,
                activeModule: activeMod,
              },
            });
          }
        }
      }

      setOnlinePeers(Array.from(byUserId.values(), (item) => item.peer));
    };

    channel
      .on("presence", { event: "sync" }, syncPresencePeers)
      .on("broadcast", { event: "workspace_updated" }, (message) => {
        const payload = (message?.payload ?? {}) as {
          ownerId?: string;
          actorId?: string;
        };
        if (payload.actorId && payload.actorId === userId) return;
        onRemoteUpdateRef.current(ownerRoomId, payload.actorId);
        scheduleActivityRefresh();
      });

    // When owner is in their own workspace with collaborators, also listen to postgres_changes
    if (!isViewingSharedWorkspace && ownerRoomId === userId) {
      channel.on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "user_workspace",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          onRemoteUpdateRef.current(userId);
          scheduleActivityRefresh();
        }
      );
    }

    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        channelSubscribedRef.current = true;
        const name = actorNameRef.current || "Criador";
        void channel.track({
          userId,
          name,
          initials: computeInitials(name),
          activeModule: activeModuleRef.current,
          updatedAt: Date.now(),
        });
      }
    });

    return () => {
      channelSubscribedRef.current = false;
      if (channelRef.current === channel) {
        channelRef.current = null;
      }
      void client.removeChannel(channel);
      setOnlinePeers([]);
    };
  }, [
    sandboxMode,
    isSupabaseEnabled,
    userId,
    effectiveWorkspaceOwnerId,
    hasCollaborators,
    activeRealtimeTopic,
    isViewingSharedWorkspace,
    scheduleActivityRefresh,
  ]);

  // Re-track active module & display name when navigating between tabs
  useEffect(() => {
    if (!channelRef.current || !channelSubscribedRef.current || !userId) return;
    const name = resolvedActorName || "Criador";
    void channelRef.current.track({
      userId,
      name,
      initials: computeInitials(name),
      activeModule: advertisedPresenceModule,
      updatedAt: Date.now(),
    });
  }, [advertisedPresenceModule, resolvedActorName, userId]);

  return {
    resolvedActorName,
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
    effectiveWorkspaceOwnerId,
    onlinePeers,
    activityEntries,
    actorDailyCounts,
    activityActors,
    isActivityLoading,
    refreshActivity,
    logActivity,
    broadcastWorkspaceUpdated,
  };
}
