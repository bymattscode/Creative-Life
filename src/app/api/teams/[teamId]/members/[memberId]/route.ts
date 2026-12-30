import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import {
  canAssignRole,
  canManageMember,
  isValidTeamRole,
  type TeamRole,
} from "@/lib/collaboration/roles";
import type { TeamMemberItem } from "@/lib/collaboration/types";
import {
  isMissingTableError,
  isValidUuid,
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
} from "@/lib/collaboration/server";
import {
  MIGRATION_0007_REQUIRED_ERROR,
  normalizeShareStatus,
  normalizeTeamRole,
  normalizeTeamStatus,
  resolveTeamAccess,
  type RawTeamMemberRow,
} from "@/lib/collaboration/team-server";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ teamId: string; memberId: string }> }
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
      `teams:members:patch:${auth.user.id}`,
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

    const { teamId, memberId } = await context.params;
    if (!isValidUuid(teamId) || !isValidUuid(memberId)) {
      return jsonNoStore(
        { ok: false, error: "Identificador inválido." },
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
      return jsonNoStore(
        { ok: false, error: "Não foi possível validar acesso ao quadro." },
        500
      );
    }

    if (!access) {
      return jsonNoStore({ ok: false, error: "Membro não encontrado." }, 404);
    }

    if (normalizeTeamStatus(access.team.status) === "archived") {
      return jsonNoStore(
        {
          ok: false,
          error: "Reative o quadro antes de alterar permissões de membros.",
        },
        409
      );
    }

    const { data: targetData, error: targetErr } = await admin
      .from("team_members")
      .select(
        "id, team_id, user_id, invited_email, invite_token, role, allowed_modules, status, created_at, updated_at"
      )
      .eq("id", memberId)
      .eq("team_id", teamId)
      .in("status", ["pending", "accepted"])
      .maybeSingle();

    if (targetErr) {
      return jsonNoStore(
        { ok: false, error: "Não foi possível consultar o participante." },
        500
      );
    }

    const target = targetData as RawTeamMemberRow | null;
    if (!target) {
      return jsonNoStore({ ok: false, error: "Membro não encontrado." }, 404);
    }

    const targetCurrentRole: TeamRole =
      target.user_id && target.user_id === access.team.owner_id
        ? "owner"
        : normalizeTeamRole(target.role);

    if (targetCurrentRole === "owner") {
      return jsonNoStore(
        {
          ok: false,
          error:
            "O cargo do proprietário não pode ser alterado diretamente. Use transferir propriedade.",
        },
        403
      );
    }

    if (!canManageMember(access.role, targetCurrentRole)) {
      return jsonNoStore(
        {
          ok: false,
          error: "Seu cargo não permite gerenciar este participante.",
        },
        403
      );
    }

    const payload = body as Record<string, unknown>;
    const updates: Record<string, unknown> = {};

    if (payload.role !== undefined) {
      if (!isValidTeamRole(payload.role) || payload.role === "owner") {
        return jsonNoStore(
          { ok: false, error: "Cargo informado é inválido." },
          400
        );
      }
      if (!canAssignRole(access.role, payload.role)) {
        return jsonNoStore(
          {
            ok: false,
            error: "Seu cargo não permite atribuir esse nível de permissão.",
          },
          403
        );
      }
      updates.role = payload.role;
    }

    if (payload.allowedModules !== undefined) {
      const requestedModules = sanitizeAllowedModules(payload.allowedModules);
      if (requestedModules.length === 0) {
        return jsonNoStore(
          { ok: false, error: "Selecione pelo menos uma área." },
          400
        );
      }
      const teamAllowedSet = new Set(access.teamAllowedModules);
      const actorAllowedSet = new Set(access.myAllowedModules);
      const validModules = requestedModules.filter((mod) => {
        if (!teamAllowedSet.has(mod)) return false;
        if (access.role === "admin" && !actorAllowedSet.has(mod)) return false;
        return true;
      });
      if (
        validModules.length === 0 ||
        validModules.length !== requestedModules.length
      ) {
        return jsonNoStore(
          {
            ok: false,
            error: "Selecione apenas áreas liberadas neste quadro.",
          },
          400
        );
      }
      updates.allowed_modules = validModules;
    }

    if (Object.keys(updates).length === 0) {
      return jsonNoStore(
        { ok: false, error: "Nenhuma alteração válida informada." },
        400
      );
    }

    updates.updated_at = new Date().toISOString();

    const { data: updated, error: updateErr } = await admin
      .from("team_members")
      .update(updates)
      .eq("id", memberId)
      .eq("team_id", teamId)
      .select(
        "id, team_id, user_id, invited_email, invite_token, role, allowed_modules, status, created_at, updated_at"
      )
      .single();

    if (updateErr || !updated) {
      console.error("[Teams Members PATCH] Falha ao atualizar membro:", {
        code: updateErr?.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível atualizar o participante." },
        500
      );
    }

    const updatedRow = updated as RawTeamMemberRow;
    const profileMap = updatedRow.user_id
      ? await resolveUserDisplayProfiles(admin, [updatedRow.user_id])
      : new Map();
    const info = updatedRow.user_id ? profileMap.get(updatedRow.user_id) : null;

    const member: TeamMemberItem = {
      id: updatedRow.id,
      teamId: updatedRow.team_id,
      userId: updatedRow.user_id,
      name: info?.name ?? null,
      email: updatedRow.invited_email ?? info?.email ?? null,
      avatarUrl: info?.avatarUrl ?? null,
      inviteToken: updatedRow.invite_token,
      role: normalizeTeamRole(updatedRow.role),
      allowedModules: sanitizeAllowedModules(updatedRow.allowed_modules),
      status: normalizeShareStatus(updatedRow.status),
      createdAt: updatedRow.created_at,
      updatedAt: updatedRow.updated_at,
    };

    return jsonNoStore({ ok: true, member }, 200);
  } catch (err) {
    console.error("[Teams Members PATCH] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao atualizar membro."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao atualizar participante." },
      500
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ teamId: string; memberId: string }> }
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
      `teams:members:delete:${auth.user.id}`,
      40,
      15 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        { ok: false, error: "Muitas remoções em sequência. Aguarde." },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    const { teamId, memberId } = await context.params;
    const isSelfLeaveAlias = memberId === "me";
    if (!isValidUuid(teamId) || (!isSelfLeaveAlias && !isValidUuid(memberId))) {
      return jsonNoStore(
        { ok: false, error: "Identificador inválido." },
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

    // Uniform 404 for non-participants
    if (!access) {
      return jsonNoStore({ ok: false, error: "Membro não encontrado." }, 404);
    }

    const resolvedMemberId = isSelfLeaveAlias
      ? (access.memberRow?.id ?? "")
      : memberId;
    if (!resolvedMemberId) {
      return jsonNoStore({ ok: false, error: "Membro não encontrado." }, 404);
    }

    const { data: targetData, error: targetErr } = await admin
      .from("team_members")
      .select(
        "id, team_id, user_id, invited_email, invite_token, role, allowed_modules, status, created_at, updated_at"
      )
      .eq("id", resolvedMemberId)
      .eq("team_id", teamId)
      .maybeSingle();

    if (targetErr) {
      return jsonNoStore(
        { ok: false, error: "Não foi possível remover o participante." },
        500
      );
    }

    const target = targetData as RawTeamMemberRow | null;
    if (!target) {
      return jsonNoStore({ ok: false, error: "Membro não encontrado." }, 404);
    }

    const targetRole: TeamRole =
      target.user_id && target.user_id === access.team.owner_id
        ? "owner"
        : normalizeTeamRole(target.role);

    if (targetRole === "owner") {
      return jsonNoStore(
        {
          ok: false,
          error:
            "O proprietário não pode ser removido. Transfira a propriedade ou exclua o quadro.",
        },
        403
      );
    }

    const isSelfLeave = target.user_id === auth.user.id;
    if (!isSelfLeave && normalizeTeamStatus(access.team.status) === "archived") {
      return jsonNoStore(
        {
          ok: false,
          error: "Reative o quadro antes de remover participantes.",
        },
        409
      );
    }

    if (!isSelfLeave && !canManageMember(access.role, targetRole)) {
      return jsonNoStore(
        {
          ok: false,
          error: "Seu cargo não permite remover este participante.",
        },
        403
      );
    }

    const nowIso = new Date().toISOString();
    const { error: revokeErr } = await admin
      .from("team_members")
      .update({
        status: "revoked",
        updated_at: nowIso,
      })
      .eq("id", resolvedMemberId)
      .eq("team_id", teamId);

    if (revokeErr) {
      console.error("[Teams Members DELETE] Falha ao revogar membro:", {
        code: revokeErr.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível remover este participante." },
        500
      );
    }

    // Best-effort team activity log
    const idsToResolve = [auth.user.id];
    if (target.user_id && target.user_id !== auth.user.id) {
      idsToResolve.push(target.user_id);
    }
    const profileMap = await resolveUserDisplayProfiles(admin, idsToResolve);
    const actorProfile = profileMap.get(auth.user.id);
    const targetName = target.user_id
      ? (profileMap.get(target.user_id)?.name ??
        target.invited_email ??
        "participante")
      : (target.invited_email ?? "convite pendente");

    await admin.from("team_activity_log").insert({
      team_id: teamId,
      actor_id: auth.user.id,
      actor_name: actorProfile?.name ?? "Colaborador",
      actor_avatar_url: actorProfile?.avatarUrl ?? null,
      module: "workspace",
      action: "deleted",
      entity_title: isSelfLeave
        ? "saiu do quadro de equipe"
        : `removeu ${targetName} do quadro`,
      entry_type: "log",
      created_at: nowIso,
    });

    // Calculate remaining accepted non-owner participants
    const { data: remainingRows } = await admin
      .from("team_members")
      .select("user_id")
      .eq("team_id", teamId)
      .eq("status", "accepted");

    const remainingOthers = new Set<string>();
    for (const row of remainingRows ?? []) {
      if (
        typeof row.user_id === "string" &&
        row.user_id !== access.team.owner_id
      ) {
        remainingOthers.add(row.user_id);
      }
    }

    const remainingOthersCount = remainingOthers.size;

    return jsonNoStore(
      {
        ok: true,
        revokedUserId: target.user_id,
        teamId,
        teamName: access.team.name,
        remainingOthersCount,
        isEmptyNow:
          target.status === "accepted" && remainingOthersCount === 0,
      },
      200
    );
  } catch (err) {
    console.error("[Teams Members DELETE] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao remover participante."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao remover participante." },
      500
    );
  }
}
