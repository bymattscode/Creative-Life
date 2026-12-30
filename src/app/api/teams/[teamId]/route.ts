import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import { canArchiveOrDeleteTeam } from "@/lib/collaboration/roles";
import {
  isMissingTableError,
  isValidUuid,
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
  sanitizeTeamName,
} from "@/lib/collaboration/server";
import {
  MIGRATION_0007_REQUIRED_ERROR,
  normalizeTeamStatus,
  resolveTeamAccess,
  type RawTeamWorkspaceRow,
} from "@/lib/collaboration/team-server";

export async function PATCH(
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
      `teams:patch:${auth.user.id}`,
      40,
      15 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        { ok: false, error: "Muitas alterações em sequência. Aguarde." },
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
      console.error("[Teams PATCH] Falha ao buscar quadro:", {
        code: errorCode,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível carregar o quadro agora." },
        500
      );
    }

    // Uniform 404 for non-participants
    if (!access) {
      return jsonNoStore({ ok: false, error: "Quadro não encontrado." }, 404);
    }

    const team = access.team;
    if (
      team.owner_id !== auth.user.id ||
      !canArchiveOrDeleteTeam(access.role)
    ) {
      return jsonNoStore(
        {
          ok: false,
          error: "Apenas o proprietário pode alterar as configurações do quadro.",
        },
        403
      );
    }

    const payload = body as Record<string, unknown>;
    const updates: Record<string, unknown> = {};

    if (payload.name !== undefined) {
      const cleanName = sanitizeTeamName(payload.name);
      if (!cleanName || cleanName.length > 80) {
        return jsonNoStore(
          {
            ok: false,
            error: "Informe um nome de quadro entre 1 e 80 caracteres.",
          },
          400
        );
      }
      updates.name = cleanName;
    }

    let nextStatus: "active" | "archived" | undefined;
    if (payload.status !== undefined) {
      if (payload.status !== "active" && payload.status !== "archived") {
        return jsonNoStore(
          { ok: false, error: "Status de quadro inválido." },
          400
        );
      }
      nextStatus = payload.status;
      updates.status = nextStatus;
    }

    if (payload.allowedModules !== undefined) {
      const nextModules = sanitizeAllowedModules(payload.allowedModules);
      if (nextModules.length === 0) {
        return jsonNoStore(
          { ok: false, error: "Selecione pelo menos uma área para o quadro." },
          400
        );
      }
      updates.allowed_modules = nextModules;
    }

    if (Object.keys(updates).length === 0) {
      return jsonNoStore(
        { ok: false, error: "Nenhuma alteração válida informada." },
        400
      );
    }

    const nowIso = new Date().toISOString();
    updates.updated_at = nowIso;

    const { data: updatedTeam, error: updateErr } = await admin
      .from("team_workspaces")
      .update(updates)
      .eq("id", teamId)
      .eq("owner_id", auth.user.id)
      .select(
        "id, name, owner_id, allowed_modules, status, created_at, updated_at"
      )
      .single();

    if (updateErr || !updatedTeam) {
      console.error("[Teams PATCH] Falha ao atualizar quadro:", {
        code: updateErr?.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível atualizar o quadro agora." },
        500
      );
    }

    // Keep owner membership allowed_modules aligned when team allowed_modules changes
    if (Array.isArray(updates.allowed_modules)) {
      await admin
        .from("team_members")
        .update({
          allowed_modules: updates.allowed_modules,
          updated_at: nowIso,
        })
        .eq("team_id", teamId)
        .eq("user_id", auth.user.id)
        .eq("role", "owner");
    }

    const prevStatus = normalizeTeamStatus(team.status);
    if (nextStatus && nextStatus !== prevStatus) {
      const profileMap = await resolveUserDisplayProfiles(admin, [
        auth.user.id,
      ]);
      const actor = profileMap.get(auth.user.id);
      await admin.from("team_activity_log").insert({
        team_id: teamId,
        actor_id: auth.user.id,
        actor_name: actor?.name ?? "Proprietário",
        actor_avatar_url: actor?.avatarUrl ?? null,
        module: "workspace",
        action: "updated",
        entity_title:
          nextStatus === "archived"
            ? "arquivou o quadro de equipe"
            : "reativou o quadro de equipe",
        entry_type: "log",
        created_at: nowIso,
      });
    }

    const saved = updatedTeam as RawTeamWorkspaceRow;
    return jsonNoStore(
      {
        ok: true,
        team: {
          id: saved.id,
          name: saved.name,
          status: normalizeTeamStatus(saved.status),
          allowedModules: sanitizeAllowedModules(saved.allowed_modules),
          updatedAt: saved.updated_at,
        },
      },
      200
    );
  } catch (err) {
    console.error("[Teams PATCH] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao atualizar quadro."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao atualizar o quadro." },
      500
    );
  }
}

export async function DELETE(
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
      `teams:delete:${auth.user.id}`,
      20,
      15 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        { ok: false, error: "Muitas exclusões em sequência. Aguarde." },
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
      auth.user.id
    );

    if (isMissingTableError(errorCode)) {
      return jsonNoStore(
        { ok: false, error: MIGRATION_0007_REQUIRED_ERROR },
        503
      );
    }

    if (errorCode) {
      console.error("[Teams DELETE] Falha ao buscar quadro:", {
        code: errorCode,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível excluir o quadro agora." },
        500
      );
    }

    // Uniform 404 for non-participants
    if (!access) {
      return jsonNoStore({ ok: false, error: "Quadro não encontrado." }, 404);
    }

    if (
      access.team.owner_id !== auth.user.id ||
      !canArchiveOrDeleteTeam(access.role)
    ) {
      return jsonNoStore(
        {
          ok: false,
          error: "Apenas o proprietário pode excluir este quadro de equipe.",
        },
        403
      );
    }

    const { error: deleteErr } = await admin
      .from("team_workspaces")
      .delete()
      .eq("id", teamId)
      .eq("owner_id", auth.user.id);

    if (deleteErr) {
      console.error("[Teams DELETE] Falha ao excluir quadro:", {
        code: deleteErr.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível excluir o quadro agora." },
        500
      );
    }

    return jsonNoStore({ ok: true, deletedTeamId: teamId }, 200);
  } catch (err) {
    console.error("[Teams DELETE] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao excluir quadro."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao excluir o quadro." },
      500
    );
  }
}
