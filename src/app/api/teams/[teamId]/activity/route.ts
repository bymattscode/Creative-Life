import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  normalizeTimezone,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import {
  canEditTeamContent,
  canInviteTeamMembers,
} from "@/lib/collaboration/roles";
import {
  isValidShareableModule,
  type ActivityLogEntry,
  type ActorSummary,
  type ShareableModuleId,
} from "@/lib/collaboration/types";
import {
  formatDateKeyInTimezone,
  isMissingTableError,
  isValidActivityAction,
  isValidUuid,
  resolveUserDisplayProfiles,
  sanitizeActivityDetails,
  sanitizeActivityEntityId,
  sanitizeAllowedModules,
  sanitizeEntityTitle,
  sanitizePublicAvatarUrl,
} from "@/lib/collaboration/server";
import {
  MIGRATION_0007_REQUIRED_ERROR,
  normalizeTeamStatus,
  resolveTeamAccess,
} from "@/lib/collaboration/team-server";

interface RawTeamActivityRow {
  id: string;
  team_id: string;
  actor_id: string;
  actor_name: string;
  actor_avatar_url?: string | null;
  module: string;
  action: string;
  entity_title: string;
  entity_id?: string | null;
  entry_type?: string | null;
  details?: string | null;
  created_at: string;
}

const TEAM_ACTIVITY_COLUMNS =
  "id, team_id, actor_id, actor_name, actor_avatar_url, module, action, entity_title, entity_id, entry_type, details, created_at";

export async function GET(
  request: Request,
  context: { params: Promise<{ teamId: string }> }
) {
  try {
    const auth = await verifySupabaseBearerUser(request);
    if (!auth.ok) return auth.response;

    const rateLimit = consumePushRateLimit(
      `teams:activity:get:${auth.user.id}`,
      90,
      5 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        { ok: false, error: "Muitas consultas em sequência. Aguarde." },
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

    const reqUrl = new URL(request.url);
    const rawTz = reqUrl.searchParams.get("tz")?.trim();
    const timeZone = rawTz ? normalizeTimezone(rawTz) : "UTC";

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
      auth.user.id
    );

    if (isMissingTableError(errorCode)) {
      return jsonNoStore(
        { ok: true, entries: [], actorDailyCounts: {}, actors: [] },
        200
      );
    }

    if (errorCode) {
      return jsonNoStore(
        { ok: false, error: "Não foi possível validar acesso ao histórico." },
        500
      );
    }

    if (!access) {
      return jsonNoStore(
        { ok: false, error: "Você não tem acesso a este quadro de equipe." },
        403
      );
    }

    const visibleModulesSet = new Set<string>([
      "workspace",
      ...access.myAllowedModules,
    ]);
    const myModulesSet = new Set<string>(access.myAllowedModules);
    const canSeeAllActors = canInviteTeamMembers(access.role);

    const sinceIso = new Date(
      Date.now() - 372 * 24 * 60 * 60 * 1000
    ).toISOString();

    const [logsRes, membersRes] = await Promise.all([
      admin
        .from("team_activity_log")
        .select(TEAM_ACTIVITY_COLUMNS)
        .eq("team_id", teamId)
        .gte("created_at", sinceIso)
        .order("created_at", { ascending: false })
        .limit(5000),
      admin
        .from("team_members")
        .select("user_id, allowed_modules")
        .eq("team_id", teamId)
        .eq("status", "accepted"),
    ]);

    if (isMissingTableError(logsRes.error?.code)) {
      return jsonNoStore(
        { ok: true, entries: [], actorDailyCounts: {}, actors: [] },
        200
      );
    }

    if (logsRes.error) {
      console.error("[Team Activity GET] Falha ao ler atividades:", {
        code: logsRes.error.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível carregar o histórico." },
        500
      );
    }

    const rawRows = (logsRes.data ?? []) as RawTeamActivityRow[];
    const allowedPeerIds = new Set<string>([
      access.team.owner_id,
      auth.user.id,
    ]);
    const actorDailyCounts: Record<string, Record<string, number>> = {};
    const actorIdsSet = new Set<string>([access.team.owner_id]);
    const fallbackActorNames = new Map<string, string>();
    const fallbackActorAvatars = new Map<string, string>();

    if (Array.isArray(membersRes.data)) {
      for (const m of membersRes.data) {
        if (typeof m.user_id !== "string" || !isValidUuid(m.user_id)) continue;
        if (!canSeeAllActors && m.user_id !== auth.user.id) {
          const peerMods = sanitizeAllowedModules(m.allowed_modules);
          if (!peerMods.some((mod) => myModulesSet.has(mod))) {
            continue;
          }
        }
        allowedPeerIds.add(m.user_id);
        actorIdsSet.add(m.user_id);
      }
    }

    const visibleRows = rawRows.filter((row) => {
      if (!visibleModulesSet.has(row.module)) return false;
      if (
        !canSeeAllActors &&
        row.module === "workspace" &&
        !allowedPeerIds.has(row.actor_id)
      ) {
        return false;
      }
      return true;
    });

    for (const row of visibleRows) {
      actorIdsSet.add(row.actor_id);
      if (!fallbackActorNames.has(row.actor_id) && row.actor_name) {
        fallbackActorNames.set(row.actor_id, row.actor_name);
      }
      const rowAvatar = sanitizePublicAvatarUrl(row.actor_avatar_url);
      if (!fallbackActorAvatars.has(row.actor_id) && rowAvatar) {
        fallbackActorAvatars.set(row.actor_id, rowAvatar);
      }

      const dayKey = formatDateKeyInTimezone(row.created_at, timeZone);
      if (!actorDailyCounts[row.actor_id]) {
        actorDailyCounts[row.actor_id] = {};
      }
      actorDailyCounts[row.actor_id][dayKey] =
        (actorDailyCounts[row.actor_id][dayKey] ?? 0) + 1;
    }

    const profileMap = await resolveUserDisplayProfiles(
      admin,
      Array.from(actorIdsSet)
    );

    const entries: ActivityLogEntry[] = visibleRows.slice(0, 50).map((row) => {
      const profile = profileMap.get(row.actor_id);
      const avatarUrl =
        profile?.avatarUrl ??
        sanitizePublicAvatarUrl(row.actor_avatar_url) ??
        null;
      return {
        id: row.id,
        workspaceOwnerId: access.team.owner_id,
        teamId: row.team_id,
        actorId: row.actor_id,
        actorName: profile?.name ?? row.actor_name,
        actorAvatarUrl: avatarUrl,
        module: isValidShareableModule(row.module) ? row.module : "workspace",
        action: isValidActivityAction(row.action) ? row.action : "updated",
        entityTitle: row.entity_title,
        entityId: typeof row.entity_id === "string" ? row.entity_id : null,
        entryType: row.entry_type === "comment" ? "comment" : "log",
        details: typeof row.details === "string" ? row.details : null,
        createdAt: row.created_at,
      };
    });

    const actors: ActorSummary[] = Array.from(actorIdsSet).map((id) => {
      const info = profileMap.get(id);
      return {
        id,
        name: info?.name ?? fallbackActorNames.get(id) ?? "Colaborador",
        avatarUrl: info?.avatarUrl ?? fallbackActorAvatars.get(id) ?? null,
      };
    });

    return jsonNoStore(
      {
        ok: true,
        entries,
        actorDailyCounts,
        actors,
      },
      200
    );
  } catch (err) {
    console.error("[Team Activity GET] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao carregar atividade do quadro."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao carregar atividade." },
      500
    );
  }
}

export async function POST(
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
      `teams:activity:post:${auth.user.id}`,
      120,
      5 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        { ok: false, error: "Muitos registros de atividade em sequência." },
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonNoStore({ ok: false, error: "Corpo JSON inválido." }, 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonNoStore({ ok: false, error: "Payload inválido." }, 400);
    }

    const payload = body as Record<string, unknown>;
    const rawModule = payload.module;
    if (rawModule === "workspace" || !isValidShareableModule(rawModule)) {
      return jsonNoStore({ ok: false, error: "Módulo inválido." }, 400);
    }
    const targetModule: ShareableModuleId = rawModule;

    if (!isValidActivityAction(payload.action) || payload.action === "joined") {
      return jsonNoStore({ ok: false, error: "Ação inválida." }, 400);
    }

    const entityTitle = sanitizeEntityTitle(payload.entityTitle);
    if (!entityTitle) {
      return jsonNoStore(
        { ok: false, error: "Título do item ausente." },
        400
      );
    }

    const entityId = sanitizeActivityEntityId(payload.entityId);
    const entryType: "log" | "comment" =
      payload.entryType === "comment" || payload.action === "commented"
        ? "comment"
        : "log";
    const details = sanitizeActivityDetails(payload.details);

    if (entryType === "comment" && !details) {
      return jsonNoStore(
        { ok: false, error: "Texto do comentário ausente." },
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
      auth.user.id
    );

    if (isMissingTableError(errorCode)) {
      return jsonNoStore(
        { ok: false, error: MIGRATION_0007_REQUIRED_ERROR },
        503
      );
    }

    if (errorCode) {
      return jsonNoStore(
        { ok: false, error: "Não foi possível validar acesso ao quadro." },
        500
      );
    }

    if (!access) {
      return jsonNoStore(
        { ok: false, error: "Sem permissão neste quadro de equipe." },
        403
      );
    }

    if (normalizeTeamStatus(access.team.status) === "archived") {
      return jsonNoStore(
        {
          ok: false,
          error: "Este quadro está arquivado em modo somente leitura.",
        },
        409
      );
    }

    if (!canEditTeamContent(access.role)) {
      return jsonNoStore(
        {
          ok: false,
          error: "Apenas editores e administradores podem registrar alterações.",
        },
        403
      );
    }

    if (!access.myAllowedModules.includes(targetModule)) {
      return jsonNoStore(
        { ok: false, error: "Sem permissão de edição nesta área." },
        403
      );
    }

    const profileMap = await resolveUserDisplayProfiles(admin, [auth.user.id]);
    const actorProfile = profileMap.get(auth.user.id);
    const actorName = actorProfile?.name ?? "Colaborador";
    const actorAvatarUrl = actorProfile?.avatarUrl ?? null;
    const nowIso = new Date().toISOString();

    const { data: insertedRow, error: insertErr } = await admin
      .from("team_activity_log")
      .insert({
        team_id: teamId,
        actor_id: auth.user.id,
        actor_name: actorName,
        actor_avatar_url: actorAvatarUrl,
        module: targetModule,
        action: payload.action,
        entity_title: entityTitle,
        entity_id: entityId,
        entry_type: entryType,
        details,
        created_at: nowIso,
      })
      .select(TEAM_ACTIVITY_COLUMNS)
      .single();

    if (isMissingTableError(insertErr?.code)) {
      return jsonNoStore({ ok: true, entry: null }, 200);
    }

    if (insertErr || !insertedRow) {
      console.error("[Team Activity POST] Falha ao gravar atividade:", {
        code: insertErr?.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível registrar a atividade." },
        500
      );
    }

    const row = insertedRow as RawTeamActivityRow;
    const entry: ActivityLogEntry = {
      id: row.id,
      workspaceOwnerId: access.team.owner_id,
      teamId: row.team_id,
      actorId: row.actor_id,
      actorName: row.actor_name,
      actorAvatarUrl: sanitizePublicAvatarUrl(row.actor_avatar_url),
      module: isValidShareableModule(row.module) ? row.module : targetModule,
      action: isValidActivityAction(row.action) ? row.action : payload.action,
      entityTitle: row.entity_title,
      entityId: typeof row.entity_id === "string" ? row.entity_id : entityId,
      entryType: row.entry_type === "comment" ? "comment" : entryType,
      details: typeof row.details === "string" ? row.details : details,
      createdAt: row.created_at,
    };

    return jsonNoStore({ ok: true, entry }, 201);
  } catch (err) {
    console.error("[Team Activity POST] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao registrar atividade."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao registrar atividade." },
      500
    );
  }
}
