import { randomBytes } from "node:crypto";
import { createEmptyState } from "@/lib/storage/demo-data";
import { migrateState } from "@/lib/storage/local-storage-repo";
import type { AppState } from "@/lib/storage/types";
import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import type {
  PendingTeamInviteForMe,
  TeamDataSource,
  TeamWorkspaceSummary,
} from "@/lib/collaboration/types";
import {
  isMissingTableError,
  pickAllowedWorkspaceState,
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
  sanitizeTeamName,
} from "@/lib/collaboration/server";
import {
  buildTeamWorkspaceSummary,
  MIGRATION_0007_REQUIRED_ERROR,
  normalizeTeamRole,
  type RawTeamMemberRow,
  type RawTeamWorkspaceRow,
} from "@/lib/collaboration/team-server";

export async function GET(request: Request) {
  try {
    const auth = await verifySupabaseBearerUser(request);
    if (!auth.ok) return auth.response;

    const rateLimit = consumePushRateLimit(
      `teams:list:${auth.user.id}`,
      80,
      5 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        {
          ok: false,
          error: "Muitas requisições em sequência. Aguarde alguns instantes.",
        },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return jsonNoStore(
        { ok: false, error: "Serviço administrativo indisponível." },
        503
      );
    }

    const userId = auth.user.id;
    const userEmail = auth.user.email?.trim().toLowerCase() ?? null;

    const [ownedTeamsRes, myMembershipsRes, pendingEmailRes] =
      await Promise.all([
        admin
          .from("team_workspaces")
          .select(
            "id, name, owner_id, allowed_modules, status, created_at, updated_at"
          )
          .eq("owner_id", userId)
          .order("updated_at", { ascending: false }),
        admin
          .from("team_members")
          .select(
            "id, team_id, user_id, invited_email, invite_token, role, allowed_modules, status, created_at, updated_at"
          )
          .eq("user_id", userId)
          .eq("status", "accepted"),
        userEmail
          ? admin
              .from("team_members")
              .select(
                "id, team_id, user_id, invited_email, invite_token, role, allowed_modules, status, created_at, updated_at"
              )
              .eq("status", "pending")
              .is("user_id", null)
              .eq("invited_email", userEmail)
              .order("created_at", { ascending: false })
          : Promise.resolve({ data: [], error: null }),
      ]);

    if (
      isMissingTableError(ownedTeamsRes.error?.code) ||
      isMissingTableError(myMembershipsRes.error?.code) ||
      isMissingTableError(pendingEmailRes.error?.code)
    ) {
      return jsonNoStore(
        {
          ok: true,
          activeTeams: [],
          archivedTeams: [],
          pendingInvitesForMe: [],
          migrationRequired: true,
        },
        200
      );
    }

    if (
      ownedTeamsRes.error ||
      myMembershipsRes.error ||
      pendingEmailRes.error
    ) {
      console.error("[Teams GET] Falha ao consultar quadros de equipe:", {
        ownedErr: ownedTeamsRes.error?.code,
        memberErr: myMembershipsRes.error?.code,
        pendingErr: pendingEmailRes.error?.code,
      });
      return jsonNoStore(
        {
          ok: false,
          error: "Não foi possível carregar os quadros de equipe agora.",
        },
        500
      );
    }

    const ownedTeams = (ownedTeamsRes.data ?? []) as RawTeamWorkspaceRow[];
    const myMemberships = (myMembershipsRes.data ?? []) as RawTeamMemberRow[];
    const pendingInviteRows = (pendingEmailRes.data ?? []) as RawTeamMemberRow[];

    const teamMap = new Map<string, RawTeamWorkspaceRow>();
    for (const t of ownedTeams) {
      teamMap.set(t.id, t);
    }

    const extraTeamIds = new Set<string>();
    for (const m of myMemberships) {
      if (!teamMap.has(m.team_id)) extraTeamIds.add(m.team_id);
    }
    for (const p of pendingInviteRows) {
      if (!teamMap.has(p.team_id)) extraTeamIds.add(p.team_id);
    }

    if (extraTeamIds.size > 0) {
      const { data: extraTeams, error: extraErr } = await admin
        .from("team_workspaces")
        .select(
          "id, name, owner_id, allowed_modules, status, created_at, updated_at"
        )
        .in("id", Array.from(extraTeamIds));

      if (extraErr) {
        console.error("[Teams GET] Falha ao carregar quadros associados:", {
          code: extraErr.code,
        });
        return jsonNoStore(
          {
            ok: false,
            error: "Não foi possível carregar os quadros de equipe agora.",
          },
          500
        );
      }

      for (const t of (extraTeams ?? []) as RawTeamWorkspaceRow[]) {
        teamMap.set(t.id, t);
      }
    }

    const participantTeamIds = Array.from(
      new Set<string>([
        ...ownedTeams.map((t) => t.id),
        ...myMemberships.map((m) => m.team_id),
      ])
    ).filter((id) => teamMap.has(id));

    const membersByTeamId = new Map<string, RawTeamMemberRow[]>();
    if (participantTeamIds.length > 0) {
      const { data: allMembersData, error: allMembersErr } = await admin
        .from("team_members")
        .select(
          "id, team_id, user_id, invited_email, invite_token, role, allowed_modules, status, created_at, updated_at"
        )
        .in("team_id", participantTeamIds)
        .in("status", ["pending", "accepted"]);

      if (allMembersErr) {
        console.error("[Teams GET] Falha ao carregar membros das equipes:", {
          code: allMembersErr.code,
        });
        return jsonNoStore(
          {
            ok: false,
            error: "Não foi possível carregar os membros das equipes.",
          },
          500
        );
      }

      for (const row of (allMembersData ?? []) as RawTeamMemberRow[]) {
        const list = membersByTeamId.get(row.team_id) ?? [];
        list.push(row);
        membersByTeamId.set(row.team_id, list);
      }
    }

    // Collect user IDs to resolve display names and real avatar URLs (strictly scoped by role/module intersection)
    const userIdsToResolve = new Set<string>([userId]);
    for (const teamId of participantTeamIds) {
      const team = teamMap.get(teamId);
      if (!team) continue;
      userIdsToResolve.add(team.owner_id);
      const teamMembers = membersByTeamId.get(teamId) ?? [];
      const isTeamOwner = team.owner_id === userId;
      const callerRow = teamMembers.find(
        (m) => m.status === "accepted" && m.user_id === userId
      );
      const isTeamAdmin =
        !isTeamOwner &&
        callerRow !== undefined &&
        normalizeTeamRole(callerRow.role) === "admin";
      const canSeeAll = isTeamOwner || isTeamAdmin;
      const callerAllowedSet = new Set(
        isTeamOwner
          ? sanitizeAllowedModules(team.allowed_modules)
          : sanitizeAllowedModules(callerRow?.allowed_modules)
      );

      for (const m of teamMembers) {
        if (!m.user_id) continue;
        if (canSeeAll || m.user_id === userId) {
          userIdsToResolve.add(m.user_id);
          continue;
        }
        if (m.status === "accepted") {
          const peerMods = sanitizeAllowedModules(m.allowed_modules);
          if (peerMods.some((mod) => callerAllowedSet.has(mod))) {
            userIdsToResolve.add(m.user_id);
          }
        }
      }
    }
    for (const pending of pendingInviteRows) {
      const team = teamMap.get(pending.team_id);
      if (team) userIdsToResolve.add(team.owner_id);
    }

    const profileMap = await resolveUserDisplayProfiles(
      admin,
      Array.from(userIdsToResolve)
    );

    const activeTeams: TeamWorkspaceSummary[] = [];
    const archivedTeams: TeamWorkspaceSummary[] = [];

    for (const teamId of participantTeamIds) {
      const team = teamMap.get(teamId);
      if (!team) continue;

      const summary = buildTeamWorkspaceSummary({
        team,
        allTeamMembers: membersByTeamId.get(teamId) ?? [],
        callerUserId: userId,
        profileMap,
      });
      if (!summary) continue;

      if (summary.status === "archived") {
        // Archived teams are preserved for owner review/reactivation
        if (summary.ownerId === userId) {
          archivedTeams.push(summary);
        }
      } else {
        activeTeams.push(summary);
      }
    }

    activeTeams.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    archivedTeams.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const pendingInvitesForMe: PendingTeamInviteForMe[] = [];
    for (const row of pendingInviteRows) {
      const team = teamMap.get(row.team_id);
      if (!team) continue;
      if (team.status !== "active") continue;
      if (team.owner_id === userId) continue;

      const ownerInfo = profileMap.get(team.owner_id);
      pendingInvitesForMe.push({
        id: row.id,
        teamId: team.id,
        teamName: team.name,
        ownerId: team.owner_id,
        ownerName: ownerInfo?.name ?? "Proprietário",
        ownerAvatarUrl: ownerInfo?.avatarUrl ?? null,
        inviteToken: row.invite_token,
        role: normalizeTeamRole(row.role),
        allowedModules: sanitizeAllowedModules(row.allowed_modules),
        createdAt: row.created_at,
      });
    }

    return jsonNoStore(
      {
        ok: true,
        activeTeams,
        archivedTeams,
        pendingInvitesForMe,
        migrationRequired: false,
      },
      200
    );
  } catch (err) {
    console.error("[Teams GET] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao listar quadros de equipe."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao listar quadros de equipe." },
      500
    );
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return jsonNoStore(
      { ok: false, error: "Origem da requisição não autorizada." },
      403
    );
  }

  try {
    const auth = await verifySupabaseBearerUser(request);
    if (!auth.ok) return auth.response;

    const rateLimit = consumePushRateLimit(
      `teams:create:${auth.user.id}`,
      20,
      15 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Muitos quadros criados em sequência. Aguarde alguns minutos.",
        },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonNoStore({ ok: false, error: "Corpo JSON inválido." }, 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonNoStore(
        { ok: false, error: "Parâmetros de criação inválidos." },
        400
      );
    }

    const payload = body as Record<string, unknown>;
    const name = sanitizeTeamName(payload.name);
    if (!name || name.length < 1 || name.length > 80) {
      return jsonNoStore(
        {
          ok: false,
          error: "Informe um nome de quadro entre 1 e 80 caracteres.",
        },
        400
      );
    }

    const dataSource: TeamDataSource | null =
      payload.dataSource === "blank" || payload.dataSource === "copy_personal"
        ? payload.dataSource
        : null;
    if (!dataSource) {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Escolha a origem dos dados (do zero ou copiar do espaço pessoal).",
        },
        400
      );
    }

    const allowedModules = sanitizeAllowedModules(payload.allowedModules);
    if (allowedModules.length === 0) {
      return jsonNoStore(
        { ok: false, error: "Selecione pelo menos uma área para o quadro." },
        400
      );
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return jsonNoStore(
        { ok: false, error: "Serviço administrativo indisponível." },
        503
      );
    }

    let initialState: AppState;
    if (dataSource === "copy_personal") {
      const { data: personalRow, error: personalErr } = await admin
        .from("user_workspace")
        .select("state")
        .eq("user_id", auth.user.id)
        .maybeSingle();

      if (personalErr && personalErr.code !== "PGRST116") {
        console.error("[Teams POST] Falha ao ler espaço pessoal para cópia:", {
          code: personalErr.code,
        });
        return jsonNoStore(
          {
            ok: false,
            error: "Não foi possível copiar os dados do seu espaço pessoal.",
          },
          500
        );
      }

      const personalState: AppState =
        personalRow?.state &&
        typeof personalRow.state === "object" &&
        !Array.isArray(personalRow.state)
          ? migrateState(personalRow.state as Partial<AppState>)
          : createEmptyState(new Date());

      initialState = pickAllowedWorkspaceState(
        personalState,
        allowedModules,
        name
      );
    } else {
      const empty = createEmptyState(new Date());
      initialState = {
        ...empty,
        profile: {
          ...empty.profile,
          name,
          onboardingCompleted: true,
          enabledModules: [...allowedModules],
        },
      };
    }

    const nowIso = new Date().toISOString();

    const { data: insertedTeam, error: insertTeamErr } = await admin
      .from("team_workspaces")
      .insert({
        name,
        owner_id: auth.user.id,
        allowed_modules: allowedModules,
        status: "active",
        state: initialState,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select(
        "id, name, owner_id, allowed_modules, status, created_at, updated_at"
      )
      .single();

    if (isMissingTableError(insertTeamErr?.code)) {
      return jsonNoStore(
        { ok: false, error: MIGRATION_0007_REQUIRED_ERROR },
        503
      );
    }

    if (insertTeamErr || !insertedTeam) {
      console.error("[Teams POST] Falha ao criar team_workspaces:", {
        code: insertTeamErr?.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível criar o quadro de equipe." },
        500
      );
    }

    const teamRow = insertedTeam as RawTeamWorkspaceRow;
    const ownerToken = randomBytes(24).toString("base64url");
    const ownerEmail = auth.user.email?.trim().toLowerCase() ?? null;

    const { data: ownerMemberRow, error: ownerMemberErr } = await admin
      .from("team_members")
      .insert({
        team_id: teamRow.id,
        user_id: auth.user.id,
        invited_email: ownerEmail,
        invite_token: ownerToken,
        role: "owner",
        allowed_modules: allowedModules,
        status: "accepted",
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select(
        "id, team_id, user_id, invited_email, invite_token, role, allowed_modules, status, created_at, updated_at"
      )
      .single();

    if (ownerMemberErr || !ownerMemberRow) {
      // Roll back team row to avoid orphan without owner membership
      await admin.from("team_workspaces").delete().eq("id", teamRow.id);
      console.error("[Teams POST] Falha ao criar linha do proprietário:", {
        code: ownerMemberErr?.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível inicializar o quadro de equipe." },
        500
      );
    }

    const profileMap = await resolveUserDisplayProfiles(admin, [auth.user.id]);
    const ownerProfile = profileMap.get(auth.user.id);

    // Best-effort initial team activity log
    await admin.from("team_activity_log").insert({
      team_id: teamRow.id,
      actor_id: auth.user.id,
      actor_name: ownerProfile?.name ?? "Proprietário",
      actor_avatar_url: ownerProfile?.avatarUrl ?? null,
      module: "workspace",
      action: "created",
      entity_title: "criou o quadro de equipe",
      entry_type: "log",
      created_at: nowIso,
    });

    const summary = buildTeamWorkspaceSummary({
      team: teamRow,
      allTeamMembers: [ownerMemberRow as RawTeamMemberRow],
      callerUserId: auth.user.id,
      profileMap,
    });

    return jsonNoStore({ ok: true, team: summary }, 201);
  } catch (err) {
    console.error("[Teams POST] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao criar quadro de equipe."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao criar quadro de equipe." },
      500
    );
  }
}
