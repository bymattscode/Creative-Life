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
  isValidShareableModule,
  type ActivityLogEntry,
  type ActorSummary,
  type ShareableModuleId,
} from "@/lib/collaboration/types";
import {
  formatDateKeyInTimezone,
  isValidActivityAction,
  isValidUuid,
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
  sanitizeEntityTitle,
} from "@/lib/collaboration/server";

interface RawActivityRow {
  id: string;
  workspace_owner_id: string;
  actor_id: string;
  actor_name: string;
  module: string;
  action: string;
  entity_title: string;
  created_at: string;
}

function isMissingTableError(code: string | undefined): boolean {
  return code === "PGRST205" || code === "42P01";
}

export async function GET(request: Request) {
  try {
    const auth = await verifySupabaseBearerUser(request);
    if (!auth.ok) return auth.response;

    const rateLimit = consumePushRateLimit(
      `workspace:activity:get:${auth.user.id}`,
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

    const reqUrl = new URL(request.url);
    const requestedOwner = reqUrl.searchParams.get("ownerId")?.trim();
    const targetOwnerId = requestedOwner || auth.user.id;
    if (!isValidUuid(targetOwnerId)) {
      return jsonNoStore(
        { ok: false, error: "Identificador de espaço inválido." },
        400
      );
    }

    const rawTz = reqUrl.searchParams.get("tz")?.trim();
    const timeZone = rawTz ? normalizeTimezone(rawTz) : "UTC";

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return jsonNoStore(
        { ok: false, error: "Serviço administrativo indisponível." },
        503
      );
    }

    const isOwner = targetOwnerId === auth.user.id;
    let memberAllowedSet: Set<string> | null = null;

    if (!isOwner) {
      const { data: share, error: shareErr } = await admin
        .from("workspace_shares")
        .select("allowed_modules, status")
        .eq("owner_id", targetOwnerId)
        .eq("member_id", auth.user.id)
        .eq("status", "accepted")
        .maybeSingle();

      if (shareErr) {
        if (isMissingTableError(shareErr.code)) {
          return jsonNoStore(
            { ok: true, entries: [], actorDailyCounts: {}, actors: [] },
            200
          );
        }
        return jsonNoStore(
          { ok: false, error: "Não foi possível validar acesso ao histórico." },
          500
        );
      }

      if (!share) {
        return jsonNoStore(
          { ok: false, error: "Você não tem acesso a este espaço." },
          403
        );
      }

      memberAllowedSet = new Set<string>([
        "workspace",
        ...sanitizeAllowedModules(share.allowed_modules),
      ]);
    }

    const sinceIso = new Date(
      Date.now() - 372 * 24 * 60 * 60 * 1000
    ).toISOString();

    const [logsRes, acceptedSharesRes] = await Promise.all([
      admin
        .from("workspace_activity_log")
        .select(
          "id, workspace_owner_id, actor_id, actor_name, module, action, entity_title, created_at"
        )
        .eq("workspace_owner_id", targetOwnerId)
        .gte("created_at", sinceIso)
        .order("created_at", { ascending: false })
        .limit(5000),
      admin
        .from("workspace_shares")
        .select("member_id, allowed_modules")
        .eq("owner_id", targetOwnerId)
        .eq("status", "accepted"),
    ]);

    if (isMissingTableError(logsRes.error?.code)) {
      return jsonNoStore(
        { ok: true, entries: [], actorDailyCounts: {}, actors: [] },
        200
      );
    }

    if (logsRes.error) {
      console.error("[Activity GET] Falha ao ler atividade:", {
        code: logsRes.error.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível carregar o histórico." },
        500
      );
    }

    const rawRows = (logsRes.data ?? []) as RawActivityRow[];
    const visibleRows = memberAllowedSet
      ? rawRows.filter((r) => memberAllowedSet!.has(r.module))
      : rawRows;

    const entries: ActivityLogEntry[] = visibleRows.slice(0, 50).map((row) => ({
      id: row.id,
      workspaceOwnerId: row.workspace_owner_id,
      actorId: row.actor_id,
      actorName: row.actor_name,
      module: isValidShareableModule(row.module) ? row.module : "workspace",
      action: isValidActivityAction(row.action) ? row.action : "updated",
      entityTitle: row.entity_title,
      createdAt: row.created_at,
    }));

    const actorDailyCounts: Record<string, Record<string, number>> = {};
    const actorIdsSet = new Set<string>([targetOwnerId]);
    const fallbackActorNames = new Map<string, string>();

    if (Array.isArray(acceptedSharesRes.data)) {
      for (const s of acceptedSharesRes.data) {
        if (typeof s.member_id !== "string" || !isValidUuid(s.member_id)) {
          continue;
        }
        if (memberAllowedSet) {
          const peerModules = sanitizeAllowedModules(s.allowed_modules);
          const sharesArea = peerModules.some(
            (mod) => mod !== ("workspace" as string) && memberAllowedSet!.has(mod)
          );
          if (!sharesArea && s.member_id !== auth.user.id) {
            continue;
          }
        }
        actorIdsSet.add(s.member_id);
      }
    }

    for (const row of visibleRows) {
      actorIdsSet.add(row.actor_id);
      if (!fallbackActorNames.has(row.actor_id) && row.actor_name) {
        fallbackActorNames.set(row.actor_id, row.actor_name);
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

    const actors: ActorSummary[] = Array.from(actorIdsSet).map((id) => ({
      id,
      name:
        profileMap.get(id)?.name ?? fallbackActorNames.get(id) ?? "Colaborador",
    }));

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
    console.error("[Activity GET] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao carregar atividade."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao carregar atividade." },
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
      `workspace:activity:post:${auth.user.id}`,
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
    const rawProvidedOwner =
      payload.ownerId !== undefined
        ? payload.ownerId
        : payload.workspaceOwnerId;

    let rawOwnerId: string;
    if (
      rawProvidedOwner === undefined ||
      rawProvidedOwner === null ||
      rawProvidedOwner === ""
    ) {
      rawOwnerId = auth.user.id;
    } else if (typeof rawProvidedOwner === "string") {
      rawOwnerId = rawProvidedOwner.trim();
    } else {
      return jsonNoStore(
        { ok: false, error: "Identificador de espaço inválido." },
        400
      );
    }

    if (!isValidUuid(rawOwnerId)) {
      return jsonNoStore(
        { ok: false, error: "Identificador de espaço inválido." },
        400
      );
    }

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

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return jsonNoStore(
        { ok: false, error: "Serviço administrativo indisponível." },
        503
      );
    }

    const isOwner = rawOwnerId === auth.user.id;
    if (!isOwner) {
      const { data: share, error: shareErr } = await admin
        .from("workspace_shares")
        .select("role, allowed_modules, status")
        .eq("owner_id", rawOwnerId)
        .eq("member_id", auth.user.id)
        .eq("status", "accepted")
        .maybeSingle();

      if (shareErr || !share) {
        return jsonNoStore(
          { ok: false, error: "Sem permissão neste espaço." },
          403
        );
      }

      if (share.role !== "editor") {
        return jsonNoStore(
          { ok: false, error: "Apenas editores podem registrar alterações." },
          403
        );
      }

      const allowed = sanitizeAllowedModules(share.allowed_modules);
      if (!allowed.includes(targetModule)) {
        return jsonNoStore(
          { ok: false, error: "Sem permissão de edição nesta área." },
          403
        );
      }
    }

    // Derive actor_id and actor_name strictly server-side
    const profileMap = await resolveUserDisplayProfiles(admin, [auth.user.id]);
    const actorName = profileMap.get(auth.user.id)?.name ?? "Colaborador";
    const nowIso = new Date().toISOString();

    const { data: inserted, error: insertErr } = await admin
      .from("workspace_activity_log")
      .insert({
        workspace_owner_id: rawOwnerId,
        actor_id: auth.user.id,
        actor_name: actorName,
        module: targetModule,
        action: payload.action,
        entity_title: entityTitle,
        created_at: nowIso,
      })
      .select(
        "id, workspace_owner_id, actor_id, actor_name, module, action, entity_title, created_at"
      )
      .single();

    if (insertErr || !inserted) {
      if (isMissingTableError(insertErr?.code)) {
        return jsonNoStore({ ok: true, entry: null }, 200);
      }
      console.error("[Activity POST] Falha ao gravar atividade:", {
        code: insertErr?.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível registrar a atividade." },
        500
      );
    }

    const row = inserted as RawActivityRow;
    const entry: ActivityLogEntry = {
      id: row.id,
      workspaceOwnerId: row.workspace_owner_id,
      actorId: row.actor_id,
      actorName: row.actor_name,
      module: isValidShareableModule(row.module) ? row.module : "workspace",
      action: isValidActivityAction(row.action) ? row.action : "updated",
      entityTitle: row.entity_title,
      createdAt: row.created_at,
    };

    return jsonNoStore({ ok: true, entry }, 201);
  } catch (err) {
    console.error("[Activity POST] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao registrar atividade."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao registrar atividade." },
      500
    );
  }
}
