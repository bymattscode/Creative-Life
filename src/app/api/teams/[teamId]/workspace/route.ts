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
import { canEditTeamContent } from "@/lib/collaboration/roles";
import {
  isMissingTableError,
  isValidUuid,
  mergeAllowedWorkspaceState,
  pickAllowedWorkspaceState,
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
  type AuthorizedAssigneeEntry,
} from "@/lib/collaboration/server";
import {
  exceedsTeamWorkspaceLimits,
  FORBIDDEN_JSON_KEYS,
  MAX_TEAM_PAYLOAD_BYTES,
  MIGRATION_0007_REQUIRED_ERROR,
  normalizeTeamStatus,
  resolveTeamAccess,
} from "@/lib/collaboration/team-server";

export async function GET(
  request: Request,
  context: { params: Promise<{ teamId: string }> }
) {
  try {
    const auth = await verifySupabaseBearerUser(request);
    if (!auth.ok) return auth.response;

    const rateLimit = consumePushRateLimit(
      `teams:workspace:get:${auth.user.id}`,
      120,
      5 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        { ok: false, error: "Muitas requisições em sequência. Aguarde." },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    const { teamId } = await context.params;
    if (!isValidUuid(teamId)) {
      return jsonNoStore(
        { ok: false, error: "Identificador de quadro inválido." },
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

    const { access, errorCode } = await resolveTeamAccess(
      admin,
      teamId,
      auth.user.id,
      true
    );

    if (isMissingTableError(errorCode)) {
      return jsonNoStore(
        { ok: false, error: MIGRATION_0007_REQUIRED_ERROR },
        503
      );
    }

    if (errorCode) {
      console.error("[Team Workspace GET] Falha ao verificar permissão:", {
        code: errorCode,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível validar acesso ao quadro." },
        500
      );
    }

    if (!access) {
      return jsonNoStore(
        { ok: false, error: "Você não tem acesso a este quadro de equipe." },
        403
      );
    }

    const status = normalizeTeamStatus(access.team.status);
    if (status === "archived" && access.team.owner_id !== auth.user.id) {
      return jsonNoStore(
        {
          ok: false,
          error: "Este quadro foi arquivado pelo proprietário.",
        },
        403
      );
    }

    const fullState: AppState =
      access.team.state &&
      typeof access.team.state === "object" &&
      !Array.isArray(access.team.state)
        ? migrateState(access.team.state as Partial<AppState>)
        : createEmptyState();

    const slicedState = pickAllowedWorkspaceState(
      fullState,
      access.myAllowedModules,
      access.team.name
    );

    return jsonNoStore(
      {
        ok: true,
        state: slicedState,
        team: {
          id: access.team.id,
          name: access.team.name,
          status,
          role: access.role,
          allowedModules: access.myAllowedModules,
        },
        updatedAt: access.team.updated_at,
      },
      200
    );
  } catch (err) {
    console.error("[Team Workspace GET] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao carregar quadro de equipe."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao carregar quadro de equipe." },
      500
    );
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ teamId: string }> }
) {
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
      `teams:workspace:put:${auth.user.id}`,
      120,
      5 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        { ok: false, error: "Muitas atualizações em sequência. Aguarde." },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    const { teamId } = await context.params;
    if (!isValidUuid(teamId)) {
      return jsonNoStore(
        { ok: false, error: "Identificador de quadro inválido." },
        400
      );
    }

    let rawText: string;
    try {
      rawText = await request.text();
    } catch {
      return jsonNoStore({ ok: false, error: "Corpo JSON inválido." }, 400);
    }

    if (Buffer.byteLength(rawText, "utf8") > MAX_TEAM_PAYLOAD_BYTES) {
      return jsonNoStore(
        { ok: false, error: "Payload excede o limite máximo permitido." },
        413
      );
    }

    let body: unknown;
    try {
      body = JSON.parse(rawText, (key, value) =>
        FORBIDDEN_JSON_KEYS.has(key) ? undefined : value
      );
    } catch {
      return jsonNoStore({ ok: false, error: "Corpo JSON inválido." }, 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonNoStore({ ok: false, error: "Payload inválido." }, 400);
    }

    const rawIncomingState = (body as Record<string, unknown>).state;
    if (
      !rawIncomingState ||
      typeof rawIncomingState !== "object" ||
      Array.isArray(rawIncomingState)
    ) {
      return jsonNoStore(
        { ok: false, error: "Estado do quadro ausente ou inválido." },
        400
      );
    }

    if (
      exceedsTeamWorkspaceLimits(rawIncomingState as Record<string, unknown>)
    ) {
      return jsonNoStore(
        {
          ok: false,
          error: "Limite máximo de itens excedido neste quadro.",
        },
        413
      );
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return jsonNoStore(
        { ok: false, error: "Serviço administrativo indisponível." },
        503
      );
    }

    const { access, errorCode } = await resolveTeamAccess(
      admin,
      teamId,
      auth.user.id,
      true
    );

    if (isMissingTableError(errorCode)) {
      return jsonNoStore(
        { ok: false, error: MIGRATION_0007_REQUIRED_ERROR },
        503
      );
    }

    if (errorCode) {
      console.error("[Team Workspace PUT] Falha ao verificar acesso:", {
        code: errorCode,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível validar permissão de edição." },
        500
      );
    }

    if (!access) {
      return jsonNoStore(
        { ok: false, error: "Você não tem acesso a este quadro de equipe." },
        403
      );
    }

    if (normalizeTeamStatus(access.team.status) === "archived") {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Este quadro está arquivado. Reative-o para fazer alterações.",
        },
        409
      );
    }

    if (!canEditTeamContent(access.role)) {
      return jsonNoStore(
        {
          ok: false,
          error: "Membros possuem apenas permissão de leitura neste quadro.",
        },
        403
      );
    }

    const { data: acceptedMembers } = await admin
      .from("team_members")
      .select("user_id, allowed_modules")
      .eq("team_id", teamId)
      .eq("status", "accepted");

    const teamAllowedSet = new Set(access.teamAllowedModules);
    const weekMemberIds = new Set<string>();
    const contentMemberIds = new Set<string>();
    if (teamAllowedSet.has("week")) weekMemberIds.add(access.team.owner_id);
    if (teamAllowedSet.has("content")) {
      contentMemberIds.add(access.team.owner_id);
    }

    const idsToResolve = new Set<string>([access.team.owner_id, auth.user.id]);

    if (Array.isArray(acceptedMembers)) {
      for (const row of acceptedMembers) {
        const uid = typeof row.user_id === "string" ? row.user_id.trim() : "";
        if (!uid || !isValidUuid(uid)) continue;
        const memberMods = sanitizeAllowedModules(row.allowed_modules).filter(
          (m) => teamAllowedSet.has(m)
        );
        if (memberMods.includes("week")) {
          weekMemberIds.add(uid);
          idsToResolve.add(uid);
        }
        if (memberMods.includes("content")) {
          contentMemberIds.add(uid);
          idsToResolve.add(uid);
        }
      }
    }

    const profileMap = await resolveUserDisplayProfiles(
      admin,
      Array.from(idsToResolve)
    );
    const editorProfile = profileMap.get(auth.user.id);
    const editorName = editorProfile?.name ?? "Colaborador";
    const editorAvatarUrl = editorProfile?.avatarUrl ?? null;

    const weekParticipantsMap = new Map<string, AuthorizedAssigneeEntry>();
    for (const pid of weekMemberIds) {
      const info = profileMap.get(pid);
      if (info) {
        weekParticipantsMap.set(pid, {
          name: info.name,
          avatarUrl: info.avatarUrl,
        });
      }
    }

    const contentParticipantsMap = new Map<string, AuthorizedAssigneeEntry>();
    for (const pid of contentMemberIds) {
      const info = profileMap.get(pid);
      if (info) {
        contentParticipantsMap.set(pid, {
          name: info.name,
          avatarUrl: info.avatarUrl,
        });
      }
    }

    const currentTeamState: AppState =
      access.team.state &&
      typeof access.team.state === "object" &&
      !Array.isArray(access.team.state)
        ? migrateState(access.team.state as Partial<AppState>)
        : createEmptyState();

    const mergedState = mergeAllowedWorkspaceState(
      currentTeamState,
      rawIncomingState as Partial<AppState>,
      access.myAllowedModules,
      {
        editorActor: {
          id: auth.user.id,
          name: editorName,
          avatarUrl: editorAvatarUrl,
        },
        authorizedParticipantsByModule: {
          week: weekParticipantsMap,
          content: contentParticipantsMap,
        },
      }
    );

    const updatedAt = new Date().toISOString();
    const { data: savedRow, error: saveError } = await admin
      .from("team_workspaces")
      .update({
        state: mergedState,
        updated_at: updatedAt,
      })
      .eq("id", teamId)
      .select("updated_at")
      .single();

    if (saveError) {
      console.error("[Team Workspace PUT] Falha ao salvar estado do quadro:", {
        code: saveError.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível salvar as alterações agora." },
        500
      );
    }

    return jsonNoStore(
      {
        ok: true,
        updatedAt:
          typeof savedRow?.updated_at === "string"
            ? savedRow.updated_at
            : updatedAt,
      },
      200
    );
  } catch (err) {
    console.error("[Team Workspace PUT] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao salvar quadro de equipe."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao salvar no quadro de equipe." },
      500
    );
  }
}
