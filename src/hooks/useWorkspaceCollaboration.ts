"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { getBrowserTimezone } from "@/lib/push/client";
import type { ModuleId } from "@/lib/storage";
import {
  canEditTeamContent,
  type TeamRole,
} from "@/lib/collaboration/roles";
import {
  ACTIVE_TEAM_ID_KEY,
  ACTIVE_WORKSPACE_OWNER_KEY,
  sanitizePublicAvatarUrl,
  type ActivityAction,
  type ActivityLogEntry,
  type ActivitySummaryResponse,
  type ActorSummary,
  type OnlinePeer,
  type PendingInviteForMe,
  type PendingTeamInviteForMe,
  type ShareableModuleId,
  type SharedWorkspaceSummary,
  type TeamDataSource,
  type TeamMemberItem,
  type TeamStatus,
  type TeamWorkspaceSummary,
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

export interface CreateTeamBoardInput {
  name: string;
  dataSource: TeamDataSource;
  allowedModules: ShareableModuleId[];
}

export interface UpdateTeamBoardPatch {
  name?: string;
  status?: TeamStatus;
  allowedModules?: ShareableModuleId[];
}

export interface InviteTeamMemberInput {
  mode: "email" | "link";
  invitedEmail?: string;
  role: Exclude<TeamRole, "owner">;
  allowedModules: ShareableModuleId[];
}

export interface UpdateTeamMemberPatch {
  role?: Exclude<TeamRole, "owner">;
  allowedModules?: ShareableModuleId[];
}

export interface EvictionNotice {
  teamName: string;
  id: number;
}

export interface EmptyTeamDecision {
  teamId: string;
  teamName: string;
}

export interface TeamActionResult {
  ok: boolean;
  error?: string;
}

export interface CreateTeamActionResult extends TeamActionResult {
  team?: TeamWorkspaceSummary;
}

export interface InviteTeamMemberResult extends TeamActionResult {
  member?: TeamMemberItem;
  inviteUrl?: string;
  updatedExisting?: boolean;
}

export interface RemoveTeamMemberResult extends TeamActionResult {
  revokedUserId?: string | null;
  remainingOthersCount?: number;
  isEmptyNow?: boolean;
}

interface UseWorkspaceCollaborationParams {
  sandboxMode: boolean;
  isSupabaseEnabled: boolean;
  userId: string | null;
  profileName: string;
  authActorName: string | null;
  authAvatarUrl: string | null;
  activeModule: ModuleId;
  onRemoteTeamUpdate: (teamId: string, remoteActorId?: string) => void;
}

export interface WorkspaceCollaborationState {
  resolvedActorName: string;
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
  isReadOnly: boolean;
  hasAnyTeams: boolean;
  isCollaborativeSpace: boolean;
  evictionNotice: EvictionNotice | null;
  clearEvictionNotice: () => void;
  emptyTeamDecision: EmptyTeamDecision | null;
  clearEmptyTeamDecision: () => void;
  handleTeamAccessRevoked: (teamId: string, teamName?: string) => void;
  getParticipantsForModule: (
    moduleId: ShareableModuleId
  ) => WorkspaceParticipant[];
  onlinePeers: OnlinePeer[];
  activityEntries: ActivityLogEntry[];
  actorDailyCounts: Record<string, Record<string, number>>;
  activityActors: ActorSummary[];
  isActivityLoading: boolean;
  refreshActivity: () => Promise<void>;
  logActivity: (input: LogActivityInput) => void;
  broadcastTeamUpdated: (teamId: string) => void;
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

  // Compatibility aliases preserved cleanly during incremental UI migration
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
  hasSharedSpaces: boolean;
  hasCollaborators: boolean;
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
  authAvatarUrl,
  activeModule,
  onRemoteTeamUpdate,
}: UseWorkspaceCollaborationParams): WorkspaceCollaborationState {
  const [activeTeams, setActiveTeams] = useState<TeamWorkspaceSummary[]>([]);
  const [archivedTeams, setArchivedTeams] = useState<TeamWorkspaceSummary[]>(
    []
  );
  const [pendingTeamInvites, setPendingTeamInvites] = useState<
    PendingTeamInviteForMe[]
  >([]);
  const [teamsMigrationRequired, setTeamsMigrationRequired] = useState(false);
  const [teamsLoaded, setTeamsLoaded] = useState(false);

  const [activeTeamId, setActiveTeamId] = useState<string | null>(null);
  const [onlinePeers, setOnlinePeers] = useState<OnlinePeer[]>([]);
  const [activityEntries, setActivityEntries] = useState<ActivityLogEntry[]>(
    []
  );
  const [actorDailyCounts, setActorDailyCounts] = useState<
    Record<string, Record<string, number>>
  >({});
  const [activityActors, setActivityActors] = useState<ActorSummary[]>([]);
  const [isActivityLoading, setIsActivityLoading] = useState(false);

  const [evictionNotice, setEvictionNotice] = useState<EvictionNotice | null>(
    null
  );
  const [emptyTeamDecision, setEmptyTeamDecision] =
    useState<EmptyTeamDecision | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const channelSubscribedRef = useRef(false);
  const channelTeamIdRef = useRef<string | null>(null);
  const activeModuleRef = useRef<ModuleId>(activeModule);
  const actorNameRef = useRef<string>(authActorName || profileName || "Criador");
  const avatarUrlRef = useRef<string | null>(authAvatarUrl);
  const onRemoteUpdateRef = useRef(onRemoteTeamUpdate);
  const activityRefreshTimerRef = useRef<number | null>(null);
  const coalesceTimersRef = useRef<Map<string, number>>(new Map());
  const activeUserIdRef = useRef<string | null>(userId);
  const activeTeamIdRef = useRef<string | null>(activeTeamId);
  const activeTeamRef = useRef<TeamWorkspaceSummary | null>(null);
  const allTeamsRef = useRef<TeamWorkspaceSummary[]>([]);
  const selfLeavingTeamIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeModuleRef.current = activeModule;
  }, [activeModule]);

  useEffect(() => {
    avatarUrlRef.current = authAvatarUrl;
  }, [authAvatarUrl]);

  useEffect(() => {
    onRemoteUpdateRef.current = onRemoteTeamUpdate;
  }, [onRemoteTeamUpdate]);

  useEffect(() => {
    activeUserIdRef.current = userId;
  }, [userId]);

  useEffect(() => {
    activeTeamIdRef.current = activeTeamId;
  }, [activeTeamId]);

  const persistActiveTeamId = useCallback((teamId: string | null) => {
    if (typeof window === "undefined") return;
    try {
      if (teamId) {
        window.sessionStorage.setItem(ACTIVE_TEAM_ID_KEY, teamId);
      } else {
        window.sessionStorage.removeItem(ACTIVE_TEAM_ID_KEY);
      }
      window.localStorage.removeItem(ACTIVE_TEAM_ID_KEY);
      window.sessionStorage.removeItem(ACTIVE_WORKSPACE_OWNER_KEY);
      window.localStorage.removeItem(ACTIVE_WORKSPACE_OWNER_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const switchTeam = useCallback(
    (teamId: string | null) => {
      const normalized =
        typeof teamId === "string" && teamId.trim().length > 0
          ? teamId.trim()
          : null;
      setActiveTeamId(normalized);
      persistActiveTeamId(normalized);
    },
    [persistActiveTeamId]
  );

  const clearEvictionNotice = useCallback(() => {
    setEvictionNotice(null);
  }, []);

  const clearEmptyTeamDecision = useCallback(() => {
    setEmptyTeamDecision(null);
  }, []);

  // Restore initial activeTeamId from ?team=<teamId> or sessionStorage
  useEffect(() => {
    if (sandboxMode || !isSupabaseEnabled || !userId) {
      let cancelled = false;
      void Promise.resolve().then(() => {
        if (!cancelled) {
          setActiveTeamId(null);
          setActiveTeams([]);
          setArchivedTeams([]);
          setPendingTeamInvites([]);
          setTeamsMigrationRequired(false);
          setTeamsLoaded(false);
          setOnlinePeers([]);
          setActivityEntries([]);
          setActorDailyCounts({});
          setActivityActors([]);
          setEvictionNotice(null);
          setEmptyTeamDecision(null);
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
        const queryTeam = url.searchParams.get("team")?.trim() || null;
        if (queryTeam) {
          url.searchParams.delete("team");
          const clean = `${url.pathname}${url.search}${url.hash}`;
          window.history.replaceState({}, "", clean || "/");
        }

        const storedSession =
          window.sessionStorage.getItem(ACTIVE_TEAM_ID_KEY)?.trim() || null;
        const storedLocal =
          window.localStorage.getItem(ACTIVE_TEAM_ID_KEY)?.trim() || null;

        const candidate = queryTeam ?? storedSession ?? storedLocal;
        if (candidate) {
          setActiveTeamId(candidate);
          persistActiveTeamId(candidate);
        }
      } catch {
        // Ignore URL/storage errors
      }
    });

    return () => {
      cancelled = true;
    };
  }, [sandboxMode, isSupabaseEnabled, userId, persistActiveTeamId]);

  const refreshTeams = useCallback(async () => {
    if (sandboxMode || !isSupabaseEnabled || !userId) return;
    const token = await getFreshAccessToken();
    if (!token || activeUserIdRef.current !== userId) return;

    try {
      const res = await fetch("/api/teams", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok || activeUserIdRef.current !== userId) return;
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        activeTeams?: TeamWorkspaceSummary[];
        archivedTeams?: TeamWorkspaceSummary[];
        pendingInvitesForMe?: PendingTeamInviteForMe[];
        migrationRequired?: boolean;
      } | null;
      if (!payload?.ok || activeUserIdRef.current !== userId) return;

      const nextActive = Array.isArray(payload.activeTeams)
        ? payload.activeTeams
        : [];
      const nextArchived = Array.isArray(payload.archivedTeams)
        ? payload.archivedTeams
        : [];
      const nextPending = Array.isArray(payload.pendingInvitesForMe)
        ? payload.pendingInvitesForMe
        : [];

      const previousAll = allTeamsRef.current;
      const nextAll = [...nextActive, ...nextArchived];
      allTeamsRef.current = nextAll;

      setActiveTeams(nextActive);
      setArchivedTeams(nextArchived);
      setPendingTeamInvites(nextPending);
      setTeamsMigrationRequired(Boolean(payload.migrationRequired));
      setTeamsLoaded(true);

      const currentId = activeTeamIdRef.current;
      if (currentId && !nextAll.some((t) => t.id === currentId)) {
        const previousTeam = previousAll.find((t) => t.id === currentId);
        const wasSelfLeaving = selfLeavingTeamIdRef.current === currentId;
        if (wasSelfLeaving) {
          selfLeavingTeamIdRef.current = null;
        } else if (previousTeam && previousTeam.ownerId !== userId) {
          setEvictionNotice({
            teamName: previousTeam.name,
            id: Date.now(),
          });
        }
        setActiveTeamId(null);
        persistActiveTeamId(null);
      }
    } catch {
      // Keep previous state on transient network error
    }
  }, [sandboxMode, isSupabaseEnabled, userId, persistActiveTeamId]);

  const ejectFromTeam = useCallback(
    (teamId: string, fallbackTeamName?: string) => {
      const known = allTeamsRef.current.find((t) => t.id === teamId);
      const teamName = fallbackTeamName?.trim() || known?.name || "da equipe";

      if (selfLeavingTeamIdRef.current === teamId) {
        selfLeavingTeamIdRef.current = null;
        if (activeTeamIdRef.current === teamId) {
          setActiveTeamId(null);
          persistActiveTeamId(null);
        }
        void refreshTeams();
        return;
      }

      if (activeTeamIdRef.current === teamId) {
        setActiveTeamId(null);
        persistActiveTeamId(null);
        setEvictionNotice({
          teamName,
          id: Date.now(),
        });
      }
      void refreshTeams();
    },
    [persistActiveTeamId, refreshTeams]
  );

  const handleTeamAccessRevoked = useCallback(
    (teamId: string, teamName?: string) => {
      ejectFromTeam(teamId, teamName);
    },
    [ejectFromTeam]
  );

  // Initial team boards load when signed in
  useEffect(() => {
    if (sandboxMode || !isSupabaseEnabled || !userId) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void refreshTeams();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [sandboxMode, isSupabaseEnabled, userId, refreshTeams]);

  const activeTeam = useMemo<TeamWorkspaceSummary | null>(() => {
    if (!activeTeamId) return null;
    return (
      activeTeams.find((t) => t.id === activeTeamId) ??
      archivedTeams.find((t) => t.id === activeTeamId) ??
      null
    );
  }, [activeTeamId, activeTeams, archivedTeams]);

  useEffect(() => {
    activeTeamRef.current = activeTeam;
  }, [activeTeam]);

  const isViewingTeam = Boolean(activeTeam);
  const isTeamArchived = activeTeam?.status === "archived";
  const activeTeamRole: TeamRole = activeTeam ? activeTeam.myRole : "owner";
  const isReadOnly =
    isViewingTeam && (!canEditTeamContent(activeTeamRole) || isTeamArchived);
  const hasAnyTeams = activeTeams.length > 0 || archivedTeams.length > 0;
  const isCollaborativeSpace =
    !sandboxMode && isSupabaseEnabled && Boolean(userId) && isViewingTeam;

  const resolvedActorName = useMemo(() => {
    if (sandboxMode) {
      return profileName.trim() || "Creativo";
    }
    const cleanAuth = authActorName?.trim() || "";
    if (isViewingTeam) {
      return cleanAuth || "Colaborador";
    }
    const cleanProfile = profileName.trim();
    const isPlaceholder =
      !cleanProfile || cleanProfile === "Creativo" || cleanProfile === "Criador";
    if (!isPlaceholder) return cleanProfile;
    return cleanAuth || cleanProfile || "Criador";
  }, [sandboxMode, isViewingTeam, profileName, authActorName]);

  useEffect(() => {
    actorNameRef.current = resolvedActorName;
  }, [resolvedActorName]);

  const getParticipantsForModule = useCallback(
    (moduleId: ShareableModuleId): WorkspaceParticipant[] => {
      if (!isCollaborativeSpace || !activeTeam) {
        return [];
      }
      const seen = new Set<string>();
      const filtered: WorkspaceParticipant[] = [];
      for (const participant of activeTeam.participants) {
        if (!participant.id || seen.has(participant.id)) continue;
        if (
          participant.role === "owner" ||
          participant.allowedModules.includes(moduleId)
        ) {
          seen.add(participant.id);
          filtered.push(participant);
        }
      }
      return filtered;
    },
    [isCollaborativeSpace, activeTeam]
  );

  const activeTeamRealtimeTopic =
    isViewingTeam && !isTeamArchived && activeTeam?.realtimeTopic
      ? activeTeam.realtimeTopic
      : null;

  const activeTeamIdForEffects = activeTeam?.id ?? null;

  const refreshActivity = useCallback(async () => {
    if (
      sandboxMode ||
      !isSupabaseEnabled ||
      !userId ||
      !activeTeamIdForEffects
    ) {
      return;
    }

    const token = await getFreshAccessToken();
    if (!token || activeUserIdRef.current !== userId) return;

    setIsActivityLoading(true);
    try {
      const tz = getBrowserTimezone();
      const res = await fetch(
        `/api/teams/${encodeURIComponent(activeTeamIdForEffects)}/activity?tz=${encodeURIComponent(tz)}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }
      );
      if (res.status === 403 || res.status === 404) {
        handleTeamAccessRevoked(activeTeamIdForEffects);
        return;
      }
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
    activeTeamIdForEffects,
    handleTeamAccessRevoked,
  ]);

  // Load team activity when inside a Team Workspace; clear when in Meu Espaco
  useEffect(() => {
    if (!isCollaborativeSpace || !activeTeamIdForEffects || !userId) {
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
  }, [isCollaborativeSpace, activeTeamIdForEffects, userId, refreshActivity]);

  const scheduleActivityRefresh = useCallback(() => {
    if (typeof window === "undefined") return;
    if (activityRefreshTimerRef.current !== null) {
      window.clearTimeout(activityRefreshTimerRef.current);
    }
    activityRefreshTimerRef.current = window.setTimeout(() => {
      activityRefreshTimerRef.current = null;
      void refreshActivity();
    }, 450);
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

  const sendTeamActivityPost = useCallback(
    async (
      teamId: string,
      payload: Omit<LogActivityInput, "coalesceKey">
    ) => {
      const token = await getFreshAccessToken();
      if (!token) return;
      try {
        const res = await fetch(
          `/api/teams/${encodeURIComponent(teamId)}/activity`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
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
          }
        );
        if (res.status === 403 || res.status === 404) {
          handleTeamAccessRevoked(teamId);
          return;
        }
        if (res.ok) {
          scheduleActivityRefresh();
        }
      } catch {
        // Fire-and-forget safe
      }
    },
    [handleTeamAccessRevoked, scheduleActivityRefresh]
  );

  const logActivity = useCallback(
    (input: LogActivityInput) => {
      if (
        sandboxMode ||
        !isSupabaseEnabled ||
        !isCollaborativeSpace ||
        isReadOnly ||
        !userId ||
        !activeTeamIdForEffects
      ) {
        return;
      }

      const targetTeamId = activeTeamIdForEffects;
      const cleanTitle = input.entityTitle.trim().slice(0, 120) || "Item";

      if (input.coalesceKey && typeof window !== "undefined") {
        const key = `${targetTeamId}:${input.coalesceKey}`;
        const existing = coalesceTimersRef.current.get(key);
        if (existing !== undefined) {
          window.clearTimeout(existing);
        }
        const timerId = window.setTimeout(() => {
          coalesceTimersRef.current.delete(key);
          void sendTeamActivityPost(targetTeamId, {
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

      void sendTeamActivityPost(targetTeamId, {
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
      isCollaborativeSpace,
      isReadOnly,
      userId,
      activeTeamIdForEffects,
      sendTeamActivityPost,
    ]
  );

  const sendBroadcastOnTeamChannel = useCallback(
    async (
      teamId: string,
      event: "workspace_updated" | "member_revoked" | "membership_changed",
      payload: Record<string, unknown>
    ) => {
      if (!userId || !supabase) return;

      // Fast path: reuse already subscribed active team channel
      if (
        channelRef.current &&
        channelSubscribedRef.current &&
        channelTeamIdRef.current === teamId
      ) {
        try {
          await channelRef.current.send({
            type: "broadcast",
            event,
            payload,
          });
        } catch {
          // Ignore transient broadcast error
        }
        return;
      }

      // Fallback path when acting on a team that is not currently open
      const targetTeam = allTeamsRef.current.find((t) => t.id === teamId);
      const topic = targetTeam?.realtimeTopic;
      if (!topic) return;

      const client = supabase;
      const tempChannel = client.channel(topic, {
        config: { broadcast: { self: false } },
      });

      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          void client.removeChannel(tempChannel);
          resolve();
        };
        const timeout = window.setTimeout(finish, 1800);
        tempChannel.subscribe((status) => {
          if (status === "SUBSCRIBED") {
            void tempChannel
              .send({
                type: "broadcast",
                event,
                payload,
              })
              .finally(() => {
                window.clearTimeout(timeout);
                finish();
              });
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            window.clearTimeout(timeout);
            finish();
          }
        });
      });
    },
    [userId]
  );

  const broadcastTeamUpdated = useCallback(
    (teamId: string) => {
      if (!userId) return;
      void sendBroadcastOnTeamChannel(teamId, "workspace_updated", {
        teamId,
        actorId: userId,
        at: Date.now(),
      });
    },
    [sendBroadcastOnTeamChannel, userId]
  );

  // Layer 1 Realtime: Active Team Presence (with real avatarUrl) + Broadcast events
  useEffect(() => {
    if (
      sandboxMode ||
      !isSupabaseEnabled ||
      !supabase ||
      !userId ||
      !activeTeamIdForEffects ||
      !activeTeamRealtimeTopic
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
    const roomTeamId = activeTeamIdForEffects;
    const channel = client.channel(activeTeamRealtimeTopic, {
      config: {
        presence: { key: userId },
        broadcast: { self: false },
      },
    });

    channelRef.current = channel;
    channelSubscribedRef.current = false;
    channelTeamIdRef.current = roomTeamId;

    const syncPresencePeers = () => {
      const state = channel.presenceState<Record<string, unknown>>();
      const currentTeam = activeTeamRef.current;
      const authorizedParticipants = new Map(
        (currentTeam?.participants ?? []).map((p) => [p.id, p])
      );
      const allowedModuleSet = new Set<string>(
        currentTeam?.myAllowedModules ?? []
      );
      const byUserId = new Map<
        string,
        { peer: OnlinePeer; updatedAt: number }
      >();

      for (const metas of Object.values(state)) {
        if (!Array.isArray(metas)) continue;
        for (const meta of metas) {
          const peerId =
            typeof meta.userId === "string" ? meta.userId.trim() : "";
          if (!peerId || peerId === userId) continue;

          // Only display peers verified in activeTeam.participants (enforces module isolation)
          const knownParticipant = authorizedParticipants.get(peerId);
          if (!knownParticipant) continue;

          const name = knownParticipant.name || "Colaborador";
          const initials =
            knownParticipant.initials || computeInitials(name);
          const avatarUrl =
            sanitizePublicAvatarUrl(knownParticipant.avatarUrl) ??
            sanitizePublicAvatarUrl(meta.avatarUrl);
          const rawMod =
            typeof meta.activeModule === "string" && meta.activeModule.trim()
              ? meta.activeModule.trim()
              : "overview";
          const activeMod = allowedModuleSet.has(rawMod) ? rawMod : "overview";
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
                avatarUrl,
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
          teamId?: string;
          actorId?: string;
        };
        if (payload.actorId && payload.actorId === userId) return;
        onRemoteUpdateRef.current(roomTeamId, payload.actorId);
        scheduleActivityRefresh();
      })
      .on("broadcast", { event: "member_revoked" }, () => {
        // Never trust peer-forged broadcast to eject directly; verify via authoritative GET /api/teams
        void refreshTeams();
      })
      .on("broadcast", { event: "membership_changed" }, (message) => {
        const payload = (message?.payload ?? {}) as {
          teamId?: string;
          teamName?: string;
          remainingOthersCount?: number;
        };
        void refreshTeams();
        if (
          payload.teamId &&
          payload.teamId === activeTeamIdRef.current &&
          payload.remainingOthersCount === 0 &&
          activeTeamRef.current?.ownerId === userId
        ) {
          setEmptyTeamDecision({
            teamId: payload.teamId,
            teamName:
              payload.teamName || activeTeamRef.current?.name || "da equipe",
          });
        }
      });

    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        channelSubscribedRef.current = true;
        const name = actorNameRef.current || "Criador";
        void channel.track({
          userId,
          name,
          initials: computeInitials(name),
          avatarUrl: avatarUrlRef.current ?? null,
          activeModule: activeModuleRef.current,
          updatedAt: Date.now(),
        });
      }
    });

    return () => {
      channelSubscribedRef.current = false;
      if (channelRef.current === channel) {
        channelRef.current = null;
        channelTeamIdRef.current = null;
      }
      void client.removeChannel(channel);
      setOnlinePeers([]);
    };
  }, [
    sandboxMode,
    isSupabaseEnabled,
    userId,
    activeTeamIdForEffects,
    activeTeamRealtimeTopic,
    refreshTeams,
    scheduleActivityRefresh,
  ]);

  // Re-track active module, name & avatarUrl when navigating inside a Team Workspace
  useEffect(() => {
    if (!channelRef.current || !channelSubscribedRef.current || !userId) return;
    const name = resolvedActorName || "Criador";
    void channelRef.current.track({
      userId,
      name,
      initials: computeInitials(name),
      avatarUrl: authAvatarUrl ?? null,
      activeModule,
      updatedAt: Date.now(),
    });
  }, [activeModule, resolvedActorName, authAvatarUrl, userId]);

  // Layer 2 Realtime: postgres_changes on public.team_members filtered strictly by user_id=eq.${userId}
  const shouldWatchMemberChanges = useMemo(() => {
    if (sandboxMode || !isSupabaseEnabled || !userId) return false;
    return (
      isViewingTeam || activeTeams.some((team) => team.myRole !== "owner")
    );
  }, [sandboxMode, isSupabaseEnabled, userId, isViewingTeam, activeTeams]);

  useEffect(() => {
    if (!shouldWatchMemberChanges || !supabase || !userId) return;
    const client = supabase;
    const watchChannel = client.channel(`team-member-watch:${userId}`);

    watchChannel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "team_members",
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        if (payload.eventType === "DELETE") {
          const oldRow = (payload.old ?? {}) as { team_id?: string };
          const deletedTeamId =
            typeof oldRow.team_id === "string" ? oldRow.team_id : "";
          if (deletedTeamId) {
            ejectFromTeam(deletedTeamId);
          } else {
            void refreshTeams();
          }
          return;
        }

        const nextRow = (payload.new ?? {}) as {
          team_id?: string;
          status?: string;
        };
        const teamId =
          typeof nextRow.team_id === "string" ? nextRow.team_id : "";
        if (!teamId) return;

        if (nextRow.status === "revoked") {
          ejectFromTeam(teamId);
          return;
        }
        void refreshTeams();
      }
    );

    watchChannel.subscribe();

    return () => {
      void client.removeChannel(watchChannel);
    };
  }, [shouldWatchMemberChanges, userId, ejectFromTeam, refreshTeams]);

  // Team management actions
  const createTeamBoard = useCallback(
    async (input: CreateTeamBoardInput): Promise<CreateTeamActionResult> => {
      const token = await getFreshAccessToken();
      if (!token) {
        return {
          ok: false,
          error: "Sessão expirada. Entre novamente para criar um quadro.",
        };
      }
      try {
        const res = await fetch("/api/teams", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(input),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          team?: TeamWorkspaceSummary;
          error?: string;
        } | null;

        if (!res.ok || !data?.ok || !data.team) {
          return {
            ok: false,
            error: data?.error || "Não foi possível criar o quadro de equipe.",
          };
        }

        await refreshTeams();
        switchTeam(data.team.id);
        return { ok: true, team: data.team };
      } catch {
        return {
          ok: false,
          error: "Erro de conexão ao criar o quadro de equipe.",
        };
      }
    },
    [refreshTeams, switchTeam]
  );

  const updateTeamBoard = useCallback(
    async (
      teamId: string,
      patch: UpdateTeamBoardPatch
    ): Promise<TeamActionResult> => {
      const token = await getFreshAccessToken();
      if (!token) {
        return { ok: false, error: "Sessão expirada. Entre novamente." };
      }
      try {
        const res = await fetch(`/api/teams/${encodeURIComponent(teamId)}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(patch),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
        } | null;
        if (!res.ok || !data?.ok) {
          return {
            ok: false,
            error: data?.error || "Não foi possível atualizar o quadro.",
          };
        }

        void sendBroadcastOnTeamChannel(teamId, "membership_changed", {
          teamId,
          status: patch.status,
          at: Date.now(),
        });
        if (patch.status === "archived") {
          setEmptyTeamDecision((prev) =>
            prev?.teamId === teamId ? null : prev
          );
        }
        await refreshTeams();
        return { ok: true };
      } catch {
        return { ok: false, error: "Erro de conexão ao atualizar o quadro." };
      }
    },
    [refreshTeams, sendBroadcastOnTeamChannel]
  );

  const deleteTeamBoard = useCallback(
    async (teamId: string): Promise<TeamActionResult> => {
      const token = await getFreshAccessToken();
      if (!token) {
        return { ok: false, error: "Sessão expirada. Entre novamente." };
      }
      const targetTeam = allTeamsRef.current.find((t) => t.id === teamId);
      selfLeavingTeamIdRef.current = teamId;

      try {
        const res = await fetch(`/api/teams/${encodeURIComponent(teamId)}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
        } | null;
        if (!res.ok || !data?.ok) {
          selfLeavingTeamIdRef.current = null;
          return {
            ok: false,
            error: data?.error || "Não foi possível excluir o quadro.",
          };
        }

        // Notify online peers ONLY after server-confirmed deletion
        void sendBroadcastOnTeamChannel(teamId, "member_revoked", {
          teamId,
          teamName: targetTeam?.name ?? "da equipe",
          teamDeleted: true,
          actorId: userId,
          at: Date.now(),
        });

        setEmptyTeamDecision((prev) => (prev?.teamId === teamId ? null : prev));
        if (activeTeamIdRef.current === teamId) {
          switchTeam(null);
        }
        await refreshTeams();
        return { ok: true };
      } catch {
        selfLeavingTeamIdRef.current = null;
        return { ok: false, error: "Erro de conexão ao excluir o quadro." };
      }
    },
    [refreshTeams, sendBroadcastOnTeamChannel, switchTeam, userId]
  );

  const inviteTeamMember = useCallback(
    async (
      teamId: string,
      input: InviteTeamMemberInput
    ): Promise<InviteTeamMemberResult> => {
      const token = await getFreshAccessToken();
      if (!token) {
        return { ok: false, error: "Sessão expirada. Entre novamente." };
      }
      try {
        const res = await fetch(
          `/api/teams/${encodeURIComponent(teamId)}/members`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(input),
          }
        );
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          member?: TeamMemberItem;
          inviteUrl?: string;
          updatedExisting?: boolean;
          error?: string;
        } | null;
        if (!res.ok || !data?.ok) {
          return {
            ok: false,
            error: data?.error || "Não foi possível criar o convite.",
          };
        }

        await refreshTeams();
        return {
          ok: true,
          member: data.member,
          inviteUrl: data.inviteUrl,
          updatedExisting: data.updatedExisting,
        };
      } catch {
        return { ok: false, error: "Erro de conexão ao enviar o convite." };
      }
    },
    [refreshTeams]
  );

  const updateTeamMember = useCallback(
    async (
      teamId: string,
      memberId: string,
      patch: UpdateTeamMemberPatch
    ): Promise<TeamActionResult> => {
      const token = await getFreshAccessToken();
      if (!token) {
        return { ok: false, error: "Sessão expirada. Entre novamente." };
      }
      try {
        const res = await fetch(
          `/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(memberId)}`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(patch),
          }
        );
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
        } | null;
        if (!res.ok || !data?.ok) {
          return {
            ok: false,
            error: data?.error || "Não foi possível atualizar o participante.",
          };
        }

        void sendBroadcastOnTeamChannel(teamId, "membership_changed", {
          teamId,
          at: Date.now(),
        });
        await refreshTeams();
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: "Erro de conexão ao atualizar o participante.",
        };
      }
    },
    [refreshTeams, sendBroadcastOnTeamChannel]
  );

  const removeTeamMember = useCallback(
    async (
      teamId: string,
      memberId: string
    ): Promise<RemoveTeamMemberResult> => {
      const token = await getFreshAccessToken();
      if (!token) {
        return { ok: false, error: "Sessão expirada. Entre novamente." };
      }

      const targetTeam = allTeamsRef.current.find((t) => t.id === teamId);
      const targetMember = targetTeam?.members.find((m) => m.id === memberId);
      const isLeavingSelf =
        memberId === "me" ||
        Boolean(targetMember?.userId && targetMember.userId === userId);
      if (isLeavingSelf) {
        selfLeavingTeamIdRef.current = teamId;
      }

      try {
        const res = await fetch(
          `/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(memberId)}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          revokedUserId?: string | null;
          teamId?: string;
          teamName?: string;
          remainingOthersCount?: number;
          isEmptyNow?: boolean;
          error?: string;
        } | null;
        if (!res.ok || !data?.ok) {
          if (isLeavingSelf) {
            selfLeavingTeamIdRef.current = null;
          }
          return {
            ok: false,
            error: data?.error || "Não foi possível remover o participante.",
          };
        }

        const resolvedTeamName =
          data.teamName || targetTeam?.name || "da equipe";
        const isSelfLeaveConfirmed =
          isLeavingSelf ||
          (Boolean(data.revokedUserId) && data.revokedUserId === userId);

        if (isSelfLeaveConfirmed) {
          selfLeavingTeamIdRef.current = teamId;
          await sendBroadcastOnTeamChannel(teamId, "membership_changed", {
            teamId,
            teamName: resolvedTeamName,
            remainingOthersCount: data.remainingOthersCount,
            at: Date.now(),
          });
          if (activeTeamIdRef.current === teamId) {
            switchTeam(null);
          }
        } else {
          if (data.revokedUserId) {
            void sendBroadcastOnTeamChannel(teamId, "member_revoked", {
              teamId,
              revokedUserId: data.revokedUserId,
              teamName: resolvedTeamName,
              at: Date.now(),
            });
          } else {
            void sendBroadcastOnTeamChannel(teamId, "membership_changed", {
              teamId,
              teamName: resolvedTeamName,
              remainingOthersCount: data.remainingOthersCount,
              at: Date.now(),
            });
          }

          if (targetTeam?.ownerId === userId && data.isEmptyNow === true) {
            setEmptyTeamDecision({
              teamId,
              teamName: resolvedTeamName,
            });
          }
        }

        await refreshTeams();
        return {
          ok: true,
          revokedUserId: data.revokedUserId,
          remainingOthersCount: data.remainingOthersCount,
          isEmptyNow: data.isEmptyNow,
        };
      } catch {
        if (isLeavingSelf) {
          selfLeavingTeamIdRef.current = null;
        }
        return {
          ok: false,
          error: "Erro de conexão ao remover o participante.",
        };
      }
    },
    [refreshTeams, sendBroadcastOnTeamChannel, switchTeam, userId]
  );

  const transferTeamOwnership = useCallback(
    async (teamId: string, targetUserId: string): Promise<TeamActionResult> => {
      const token = await getFreshAccessToken();
      if (!token) {
        return { ok: false, error: "Sessão expirada. Entre novamente." };
      }
      try {
        const res = await fetch(
          `/api/teams/${encodeURIComponent(teamId)}/transfer`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ targetUserId }),
          }
        );
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
        } | null;
        if (!res.ok || !data?.ok) {
          return {
            ok: false,
            error:
              data?.error || "Não foi possível transferir a propriedade agora.",
          };
        }

        void sendBroadcastOnTeamChannel(teamId, "membership_changed", {
          teamId,
          at: Date.now(),
        });
        await refreshTeams();
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: "Erro de conexão ao transferir a propriedade.",
        };
      }
    },
    [refreshTeams, sendBroadcastOnTeamChannel]
  );

  // Compatibility aliases kept clean for existing UI consumers until Phase C updates them
  const compatActiveShareRole: "owner" | "editor" | "viewer" =
    activeTeamRole === "owner"
      ? "owner"
      : canEditTeamContent(activeTeamRole) && !isTeamArchived
        ? "editor"
        : "viewer";

  const compatSharedWithMe = useMemo<SharedWorkspaceSummary[]>(
    () =>
      activeTeams.map((team) => ({
        shareId: team.id,
        ownerId: team.id,
        ownerName: team.name,
        ownerEmail: null,
        role: canEditTeamContent(team.myRole) ? "editor" : "viewer",
        allowedModules: team.myAllowedModules,
        joinedAt: team.updatedAt,
        realtimeTopic: team.realtimeTopic,
        participants: team.participants,
      })),
    [activeTeams]
  );

  const compatActiveSharedWorkspace = useMemo<SharedWorkspaceSummary | null>(
    () =>
      activeTeam
        ? {
            shareId: activeTeam.id,
            ownerId: activeTeam.id,
            ownerName: activeTeam.name,
            ownerEmail: null,
            role:
              canEditTeamContent(activeTeam.myRole) && !isTeamArchived
                ? "editor"
                : "viewer",
            allowedModules: activeTeam.myAllowedModules,
            joinedAt: activeTeam.updatedAt,
            realtimeTopic: activeTeam.realtimeTopic,
            participants: activeTeam.participants,
          }
        : null,
    [activeTeam, isTeamArchived]
  );

  const compatPendingInvites = useMemo<PendingInviteForMe[]>(
    () =>
      pendingTeamInvites.map((inv) => ({
        id: inv.id,
        ownerId: inv.ownerId,
        ownerName: inv.teamName,
        inviteToken: inv.inviteToken,
        role: canEditTeamContent(inv.role) ? "editor" : "viewer",
        allowedModules: inv.allowedModules,
        createdAt: inv.createdAt,
      })),
    [pendingTeamInvites]
  );

  const emptyShares = useMemo<WorkspaceShareItem[]>(() => [], []);

  return {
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

    // Compatibility aliases
    myShares: emptyShares,
    sharedWithMe: compatSharedWithMe,
    pendingInvitesForMe: compatPendingInvites,
    sharesLoaded: teamsLoaded,
    refreshShares: refreshTeams,
    activeWorkspaceOwnerId: activeTeamId,
    switchWorkspace: switchTeam,
    activeSharedWorkspace: compatActiveSharedWorkspace,
    isViewingSharedWorkspace: isViewingTeam,
    activeShareRole: compatActiveShareRole,
    hasSharedSpaces: hasAnyTeams,
    hasCollaborators: isCollaborativeSpace,
  };
}
