import { randomBytes } from "node:crypto";
import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import { canTransferOwnership } from "@/lib/collaboration/roles";
import {
  isMissingTableError,
  isValidUuid,
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
} from "@/lib/collaboration/server";
import {
  MIGRATION_0007_REQUIRED_ERROR,
  normalizeTeamStatus,
  resolveTeamAccess,
} from "@/lib/collaboration/team-server";

function isMissingFunctionError(code: string | undefined): boolean {
  return code === "42883" || code === "PGRST202";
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
      `teams:transfer:${auth.user.id}`,
      15,
      15 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        { ok: false, error: "Muitas tentativas em sequência. Aguarde." },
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

    const targetUserId =
      typeof (body as Record<string, unknown>).targetUserId === "string"
        ? ((body as Record<string, unknown>).targetUserId as string).trim()
        : "";

    if (!isValidUuid(targetUserId)) {
      return jsonNoStore(
        { ok: false, error: "Participante de destino inválido." },
        400
      );
    }

    if (targetUserId === auth.user.id) {
      return jsonNoStore(
        { ok: false, error: "Você já é o proprietário deste quadro." },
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
      !canTransferOwnership(access.role)
    ) {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Apenas o proprietário pode transferir a propriedade do quadro.",
        },
        403
      );
    }

    if (normalizeTeamStatus(team.status) === "archived") {
      return jsonNoStore(
        {
          ok: false,
          error: "Reative o quadro antes de transferir a propriedade.",
        },
        409
      );
    }

    const nowIso = new Date().toISOString();

    // 1. Primary path: atomic transactional RPC (transfer_team_ownership)
    const { error: rpcError } = await admin.rpc("transfer_team_ownership", {
      p_team_id: teamId,
      p_actor_id: auth.user.id,
      p_target_user_id: targetUserId,
    });

    if (rpcError) {
      if (!isMissingFunctionError(rpcError.code)) {
        const msg = rpcError.message || "";
        if (msg.includes("TARGET_NOT_ACCEPTED")) {
          return jsonNoStore(
            {
              ok: false,
              error:
                "O destinatário precisa ser um participante aceito neste quadro.",
            },
            400
          );
        }
        if (msg.includes("TEAM_ARCHIVED")) {
          return jsonNoStore(
            {
              ok: false,
              error: "Reative o quadro antes de transferir a propriedade.",
            },
            409
          );
        }
        if (msg.includes("NOT_OWNER")) {
          return jsonNoStore(
            {
              ok: false,
              error:
                "Apenas o proprietário pode transferir a propriedade do quadro.",
            },
            403
          );
        }
        console.error("[Teams Transfer POST] Falha na RPC atômica:", {
          code: rpcError.code,
        });
        return jsonNoStore(
          {
            ok: false,
            error: "Não foi possível transferir a propriedade agora.",
          },
          500
        );
      }

      // 2. Fallback path when RPC is not yet deployed: strict step checks + rollback
      const { data: targetMember, error: targetErr } = await admin
        .from("team_members")
        .select("id, user_id, role, allowed_modules, status")
        .eq("team_id", teamId)
        .eq("user_id", targetUserId)
        .eq("status", "accepted")
        .maybeSingle();

      if (targetErr) {
        return jsonNoStore(
          { ok: false, error: "Não foi possível validar o participante." },
          500
        );
      }

      if (!targetMember) {
        return jsonNoStore(
          {
            ok: false,
            error:
              "O destinatário precisa ser um participante aceito neste quadro.",
          },
          400
        );
      }

      const teamAllowedModules = sanitizeAllowedModules(team.allowed_modules);

      const { data: updatedTeam, error: updateTeamErr } = await admin
        .from("team_workspaces")
        .update({
          owner_id: targetUserId,
          updated_at: nowIso,
        })
        .eq("id", teamId)
        .eq("owner_id", auth.user.id)
        .select("id")
        .maybeSingle();

      if (updateTeamErr || !updatedTeam) {
        console.error("[Teams Transfer POST] Falha ao transferir owner_id:", {
          code: updateTeamErr?.code,
        });
        return jsonNoStore(
          {
            ok: false,
            error: "Não foi possível transferir a propriedade agora.",
          },
          500
        );
      }

      const { error: promoteErr } = await admin
        .from("team_members")
        .update({
          role: "owner",
          allowed_modules: teamAllowedModules,
          updated_at: nowIso,
        })
        .eq("id", targetMember.id)
        .eq("team_id", teamId);

      if (promoteErr) {
        // Compensating rollback of team_workspaces.owner_id
        await admin
          .from("team_workspaces")
          .update({ owner_id: auth.user.id, updated_at: nowIso })
          .eq("id", teamId)
          .eq("owner_id", targetUserId);
        console.error("[Teams Transfer POST] Falha ao promover destinatário:", {
          code: promoteErr.code,
        });
        return jsonNoStore(
          {
            ok: false,
            error: "Não foi possível concluir a transferência agora.",
          },
          500
        );
      }

      const { data: prevOwnerRow } = await admin
        .from("team_members")
        .select("id")
        .eq("team_id", teamId)
        .eq("user_id", auth.user.id)
        .eq("status", "accepted")
        .maybeSingle();

      let demoteErr: { code?: string } | null = null;
      if (prevOwnerRow?.id) {
        const res = await admin
          .from("team_members")
          .update({
            role: "admin",
            allowed_modules: teamAllowedModules,
            updated_at: nowIso,
          })
          .eq("id", prevOwnerRow.id)
          .eq("team_id", teamId);
        demoteErr = res.error;
      } else {
        const res = await admin.from("team_members").insert({
          team_id: teamId,
          user_id: auth.user.id,
          invited_email: auth.user.email?.trim().toLowerCase() ?? null,
          invite_token: randomBytes(24).toString("base64url"),
          role: "admin",
          allowed_modules: teamAllowedModules,
          status: "accepted",
          created_at: nowIso,
          updated_at: nowIso,
        });
        demoteErr = res.error;
      }

      if (demoteErr) {
        // Compensating rollback of both team_workspaces.owner_id and promoted member
        await Promise.all([
          admin
            .from("team_workspaces")
            .update({ owner_id: auth.user.id, updated_at: nowIso })
            .eq("id", teamId)
            .eq("owner_id", targetUserId),
          admin
            .from("team_members")
            .update({
              role: targetMember.role,
              allowed_modules: targetMember.allowed_modules,
              updated_at: nowIso,
            })
            .eq("id", targetMember.id)
            .eq("team_id", teamId),
        ]);
        console.error(
          "[Teams Transfer POST] Falha ao atualizar ex-proprietário:",
          { code: demoteErr.code }
        );
        return jsonNoStore(
          {
            ok: false,
            error: "Não foi possível concluir a transferência agora.",
          },
          500
        );
      }
    }

    // Record transfer in team_activity_log (best-effort)
    const profileMap = await resolveUserDisplayProfiles(admin, [
      auth.user.id,
      targetUserId,
    ]);
    const actorProfile = profileMap.get(auth.user.id);
    const targetProfile = profileMap.get(targetUserId);

    await admin.from("team_activity_log").insert({
      team_id: teamId,
      actor_id: auth.user.id,
      actor_name: actorProfile?.name ?? "Proprietário",
      actor_avatar_url: actorProfile?.avatarUrl ?? null,
      module: "workspace",
      action: "updated",
      entity_title: targetProfile?.name
        ? `transferiu a propriedade do quadro para ${targetProfile.name}`
        : "transferiu a propriedade do quadro",
      entry_type: "log",
      created_at: nowIso,
    });

    return jsonNoStore({ ok: true, newOwnerId: targetUserId }, 200);
  } catch (err) {
    console.error("[Teams Transfer POST] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao transferir propriedade."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao transferir a propriedade." },
      500
    );
  }
}
