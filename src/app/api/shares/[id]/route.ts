import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import {
  isValidShareRole,
  type ShareStatus,
  type WorkspaceShareItem,
} from "@/lib/collaboration/types";
import {
  isValidUuid,
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
} from "@/lib/collaboration/server";

interface RawShareRow {
  id: string;
  owner_id: string;
  member_id: string | null;
  member_email: string | null;
  invite_token: string;
  role: string;
  allowed_modules: string[] | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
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
      `shares:patch:${auth.user.id}`,
      40,
      15 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        {
          ok: false,
          error: "Muitas alterações em sequência. Aguarde alguns instantes.",
        },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return jsonNoStore(
        { ok: false, error: "Identificador de compartilhamento inválido." },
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
      return jsonNoStore(
        { ok: false, error: "Parâmetros de atualização inválidos." },
        400
      );
    }

    const payload = body as Record<string, unknown>;
    const updatePatch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (payload.role !== undefined) {
      if (!isValidShareRole(payload.role)) {
        return jsonNoStore(
          { ok: false, error: "Permissão inválida." },
          400
        );
      }
      updatePatch.role = payload.role;
    }

    if (payload.allowedModules !== undefined) {
      const modules = sanitizeAllowedModules(payload.allowedModules);
      if (modules.length === 0) {
        return jsonNoStore(
          {
            ok: false,
            error: "Selecione pelo menos uma área permitida.",
          },
          400
        );
      }
      updatePatch.allowed_modules = modules;
    }

    if (Object.keys(updatePatch).length <= 1) {
      return jsonNoStore(
        { ok: false, error: "Nenhuma alteração informada." },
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

    const { data: updated, error: updateError } = await admin
      .from("workspace_shares")
      .update(updatePatch)
      .eq("id", id)
      .eq("owner_id", auth.user.id)
      .neq("status", "revoked")
      .select(
        "id, owner_id, member_id, member_email, invite_token, role, allowed_modules, status, created_at, updated_at"
      )
      .maybeSingle();

    if (updateError) {
      console.error("[Shares PATCH] Falha ao atualizar permissão:", {
        code: updateError.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível atualizar a permissão." },
        500
      );
    }

    if (!updated) {
      return jsonNoStore(
        { ok: false, error: "Compartilhamento não encontrado." },
        404
      );
    }

    const row = updated as RawShareRow;
    const profiles = await resolveUserDisplayProfiles(
      admin,
      row.member_id ? [row.owner_id, row.member_id] : [row.owner_id]
    );
    const ownerInfo = profiles.get(row.owner_id);
    const memberInfo = row.member_id ? profiles.get(row.member_id) : null;

    const share: WorkspaceShareItem = {
      id: row.id,
      ownerId: row.owner_id,
      ownerName: ownerInfo?.name ?? "Você",
      memberId: row.member_id,
      memberName: memberInfo?.name ?? null,
      memberEmail: row.member_email ?? memberInfo?.email ?? null,
      inviteToken: row.invite_token,
      role: isValidShareRole(row.role) ? row.role : "viewer",
      allowedModules: sanitizeAllowedModules(row.allowed_modules),
      status: (row.status as ShareStatus) || "pending",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };

    return jsonNoStore({ ok: true, share }, 200);
  } catch (err) {
    console.error("[Shares PATCH] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao atualizar compartilhamento."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao atualizar compartilhamento." },
      500
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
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
      `shares:delete:${auth.user.id}`,
      30,
      15 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        {
          ok: false,
          error: "Muitas revogações em sequência. Aguarde alguns instantes.",
        },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return jsonNoStore(
        { ok: false, error: "Identificador de compartilhamento inválido." },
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

    const { data: existing, error: fetchError } = await admin
      .from("workspace_shares")
      .select("id, owner_id, member_id, status")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) {
      console.error("[Shares DELETE] Falha ao buscar compartilhamento:", {
        code: fetchError.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível consultar o compartilhamento." },
        500
      );
    }

    if (!existing) {
      return jsonNoStore(
        { ok: false, error: "Compartilhamento não encontrado." },
        404
      );
    }

    const isOwner = existing.owner_id === auth.user.id;
    const isMember = existing.member_id === auth.user.id;
    if (!isOwner && !isMember) {
      return jsonNoStore(
        { ok: false, error: "Compartilhamento não encontrado." },
        404
      );
    }

    const { error: revokeError } = await admin
      .from("workspace_shares")
      .update({
        status: "revoked",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (revokeError) {
      console.error("[Shares DELETE] Falha ao revogar compartilhamento:", {
        code: revokeError.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível revogar o acesso agora." },
        500
      );
    }

    return jsonNoStore({ ok: true, id, status: "revoked" }, 200);
  } catch (err) {
    console.error("[Shares DELETE] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao revogar compartilhamento."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao revogar compartilhamento." },
      500
    );
  }
}
