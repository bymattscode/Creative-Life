import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import { TEAM_ROLE_RANK, type TeamRole } from "@/lib/collaboration/roles";
import {
  isValidInviteToken,
  isValidShareRole,
  type ShareRole,
} from "@/lib/collaboration/types";
import {
  isMissingTableError,
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
} from "@/lib/collaboration/server";
import {
  normalizeTeamRole,
  normalizeTeamStatus,
} from "@/lib/collaboration/team-server";

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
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
      `shares:invite:accept:${auth.user.id}`,
      20,
      15 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Muitas tentativas em sequência. Aguarde alguns minutos e tente novamente.",
        },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    const { token } = await context.params;
    const cleanToken = token?.trim() ?? "";
    if (!isValidInviteToken(cleanToken)) {
      return jsonNoStore(
        { ok: false, error: "Link de convite inválido." },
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

    const callerEmail = auth.user.email?.trim().toLowerCase() ?? "";
    const nowIso = new Date().toISOString();

    // 1. Prioritize Team Workspace invites (public.team_members)
    const { data: teamInvite, error: teamInviteErr } = await admin
      .from("team_members")
      .select(
        "id, team_id, user_id, invited_email, role, allowed_modules, status"
      )
      .eq("invite_token", cleanToken)
      .maybeSingle();

    if (teamInviteErr && !isMissingTableError(teamInviteErr.code)) {
      console.error("[Invite Accept POST] Falha ao buscar convite de equipe:", {
        code: teamInviteErr.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível validar este convite." },
        500
      );
    }

    if (teamInvite) {
      const { data: teamRow, error: teamErr } = await admin
        .from("team_workspaces")
        .select("id, name, owner_id, allowed_modules, status")
        .eq("id", teamInvite.team_id)
        .maybeSingle();

      if (teamErr || !teamRow) {
        return jsonNoStore(
          { ok: false, error: "Quadro de equipe não encontrado." },
          404
        );
      }

      if (normalizeTeamStatus(teamRow.status) !== "active") {
        return jsonNoStore(
          {
            ok: false,
            error: "Este quadro foi arquivado e não aceita novos convites.",
          },
          410
        );
      }

      if (teamRow.owner_id === auth.user.id) {
        return jsonNoStore(
          { ok: false, error: "Você já é o proprietário deste quadro." },
          400
        );
      }

      if (teamInvite.status === "revoked") {
        return jsonNoStore(
          { ok: false, error: "Este convite foi revogado." },
          410
        );
      }

      const teamAllowedSet = new Set(
        sanitizeAllowedModules(teamRow.allowed_modules)
      );
      const inviteRoleRaw = normalizeTeamRole(teamInvite.role);
      const inviteRole: TeamRole =
        inviteRoleRaw === "owner" ? "admin" : inviteRoleRaw;
      const inviteModules = sanitizeAllowedModules(
        teamInvite.allowed_modules
      ).filter((mod) => teamAllowedSet.has(mod));

      if (teamInvite.status === "accepted") {
        if (teamInvite.user_id === auth.user.id) {
          return jsonNoStore(
            {
              ok: true,
              alreadyAccepted: true,
              inviteKind: "team",
              teamId: teamRow.id,
              teamName: teamRow.name,
              role: inviteRole,
              allowedModules: inviteModules,
            },
            200
          );
        }
        return jsonNoStore(
          {
            ok: false,
            error: "Este link de convite já foi utilizado por outra conta.",
          },
          409
        );
      }

      if (teamInvite.invited_email) {
        const expectedEmail = teamInvite.invited_email.trim().toLowerCase();
        if (!callerEmail || callerEmail !== expectedEmail) {
          return jsonNoStore(
            {
              ok: false,
              error:
                "Este convite foi enviado para outro endereço de e-mail. Entre com a conta convidada.",
            },
            403
          );
        }
      }

      // Check if caller already has an accepted membership in this team
      const { data: existingAccepted } = await admin
        .from("team_members")
        .select("id, role, allowed_modules")
        .eq("team_id", teamRow.id)
        .eq("user_id", auth.user.id)
        .eq("status", "accepted")
        .maybeSingle();

      if (existingAccepted) {
        // Atomically consume pending invite BEFORE merging permissions
        const { data: consumedRow, error: consumeErr } = await admin
          .from("team_members")
          .update({
            status: "revoked",
            updated_at: nowIso,
          })
          .eq("id", teamInvite.id)
          .eq("status", "pending")
          .select("id")
          .maybeSingle();

        if (consumeErr) {
          console.error(
            "[Invite Accept POST] Falha ao consumir convite de equipe:",
            { code: consumeErr.code }
          );
          return jsonNoStore(
            { ok: false, error: "Não foi possível processar este convite." },
            500
          );
        }

        if (!consumedRow) {
          return jsonNoStore(
            {
              ok: false,
              error: "Este convite não está mais disponível ou já foi aceito.",
            },
            409
          );
        }

        const existingRole = normalizeTeamRole(existingAccepted.role);
        const mergedRole: TeamRole =
          TEAM_ROLE_RANK[existingRole] >= TEAM_ROLE_RANK[inviteRole]
            ? existingRole
            : inviteRole;
        const mergedModules = sanitizeAllowedModules([
          ...(Array.isArray(existingAccepted.allowed_modules)
            ? existingAccepted.allowed_modules
            : []),
          ...inviteModules,
        ]).filter((mod) => teamAllowedSet.has(mod));

        const { error: mergeErr } = await admin
          .from("team_members")
          .update({
            role: mergedRole,
            allowed_modules: mergedModules,
            updated_at: nowIso,
          })
          .eq("id", existingAccepted.id);

        if (mergeErr) {
          console.error(
            "[Invite Accept POST] Falha ao mesclar permissões da equipe:",
            { code: mergeErr.code }
          );
          return jsonNoStore(
            { ok: false, error: "Não foi possível atualizar suas permissões." },
            500
          );
        }

        return jsonNoStore(
          {
            ok: true,
            inviteKind: "team",
            teamId: teamRow.id,
            teamName: teamRow.name,
            role: mergedRole,
            allowedModules: mergedModules,
          },
          200
        );
      }

      // Atomic status transition pending -> accepted
      const { data: acceptedRow, error: acceptErr } = await admin
        .from("team_members")
        .update({
          user_id: auth.user.id,
          invited_email: callerEmail || teamInvite.invited_email,
          status: "accepted",
          updated_at: nowIso,
        })
        .eq("id", teamInvite.id)
        .eq("status", "pending")
        .select("id, role, allowed_modules")
        .maybeSingle();

      if (acceptErr) {
        console.error(
          "[Invite Accept POST] Falha ao aceitar convite de equipe:",
          { code: acceptErr.code }
        );
        return jsonNoStore(
          { ok: false, error: "Não foi possível aceitar o convite agora." },
          500
        );
      }

      if (!acceptedRow) {
        return jsonNoStore(
          {
            ok: false,
            error: "Este convite não está mais disponível ou já foi aceito.",
          },
          409
        );
      }

      const profiles = await resolveUserDisplayProfiles(admin, [auth.user.id]);
      const actorProfile = profiles.get(auth.user.id);

      await admin.from("team_activity_log").insert({
        team_id: teamRow.id,
        actor_id: auth.user.id,
        actor_name: actorProfile?.name ?? "Colaborador",
        actor_avatar_url: actorProfile?.avatarUrl ?? null,
        module: "workspace",
        action: "joined",
        entity_title: "entrou no quadro de equipe",
        entry_type: "log",
        created_at: nowIso,
      });

      return jsonNoStore(
        {
          ok: true,
          inviteKind: "team",
          teamId: teamRow.id,
          teamName: teamRow.name,
          role: inviteRole,
          allowedModules: inviteModules,
        },
        200
      );
    }

    // 2. Fallback to legacy workspace_shares invites
    const { data: share, error: findError } = await admin
      .from("workspace_shares")
      .select(
        "id, owner_id, member_id, member_email, role, allowed_modules, status"
      )
      .eq("invite_token", cleanToken)
      .maybeSingle();

    if (findError) {
      console.error("[Invite Accept POST] Falha ao buscar convite:", {
        code: findError.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível validar este convite." },
        500
      );
    }

    if (!share) {
      return jsonNoStore(
        { ok: false, error: "Convite não encontrado ou inválido." },
        404
      );
    }

    if (share.owner_id === auth.user.id) {
      return jsonNoStore(
        { ok: false, error: "Você já é o proprietário deste espaço." },
        400
      );
    }

    if (share.status === "revoked") {
      return jsonNoStore(
        { ok: false, error: "Este convite foi revogado pelo proprietário." },
        410
      );
    }

    const profiles = await resolveUserDisplayProfiles(admin, [
      share.owner_id,
      auth.user.id,
    ]);
    const ownerName =
      profiles.get(share.owner_id)?.name ?? "Espaço compartilhado";
    const actorName = profiles.get(auth.user.id)?.name ?? "Colaborador";
    const role: ShareRole = isValidShareRole(share.role)
      ? share.role
      : "viewer";
    const allowedModules = sanitizeAllowedModules(share.allowed_modules);

    if (share.status === "accepted") {
      if (share.member_id === auth.user.id) {
        return jsonNoStore(
          {
            ok: true,
            alreadyAccepted: true,
            inviteKind: "legacy",
            ownerId: share.owner_id,
            ownerName,
            role,
            allowedModules,
          },
          200
        );
      }
      return jsonNoStore(
        {
          ok: false,
          error: "Este link de convite já foi utilizado por outra conta.",
        },
        409
      );
    }

    if (share.member_email) {
      const expectedEmail = share.member_email.trim().toLowerCase();
      if (!callerEmail || callerEmail !== expectedEmail) {
        return jsonNoStore(
          {
            ok: false,
            error:
              "Este convite foi enviado para outro endereço de e-mail. Entre com a conta convidada.",
          },
          403
        );
      }
    }

    const { data: existingAccepted } = await admin
      .from("workspace_shares")
      .select("id, role, allowed_modules")
      .eq("owner_id", share.owner_id)
      .eq("member_id", auth.user.id)
      .eq("status", "accepted")
      .maybeSingle();

    if (existingAccepted) {
      const { data: consumedRow, error: consumeErr } = await admin
        .from("workspace_shares")
        .update({
          status: "revoked",
          updated_at: nowIso,
        })
        .eq("id", share.id)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();

      if (consumeErr) {
        console.error("[Invite Accept POST] Falha ao consumir convite:", {
          code: consumeErr.code,
        });
        return jsonNoStore(
          { ok: false, error: "Não foi possível processar este convite agora." },
          500
        );
      }

      if (!consumedRow) {
        return jsonNoStore(
          {
            ok: false,
            error: "Este convite não está mais disponível ou já foi aceito.",
          },
          409
        );
      }

      const mergedModules = sanitizeAllowedModules([
        ...(Array.isArray(existingAccepted.allowed_modules)
          ? existingAccepted.allowed_modules
          : []),
        ...allowedModules,
      ]);
      const mergedRole: ShareRole =
        existingAccepted.role === "editor" || role === "editor"
          ? "editor"
          : "viewer";

      const { error: mergeErr } = await admin
        .from("workspace_shares")
        .update({
          role: mergedRole,
          allowed_modules: mergedModules,
          updated_at: nowIso,
        })
        .eq("id", existingAccepted.id);

      if (mergeErr) {
        console.error("[Invite Accept POST] Falha ao mesclar permissões:", {
          code: mergeErr.code,
        });
        return jsonNoStore(
          { ok: false, error: "Não foi possível atualizar suas permissões." },
          500
        );
      }

      return jsonNoStore(
        {
          ok: true,
          inviteKind: "legacy",
          ownerId: share.owner_id,
          ownerName,
          role: mergedRole,
          allowedModules: mergedModules,
        },
        200
      );
    }

    const { data: acceptedRow, error: acceptError } = await admin
      .from("workspace_shares")
      .update({
        member_id: auth.user.id,
        member_email: callerEmail || share.member_email,
        status: "accepted",
        updated_at: nowIso,
      })
      .eq("id", share.id)
      .eq("status", "pending")
      .select("id, owner_id, role, allowed_modules")
      .maybeSingle();

    if (acceptError) {
      console.error("[Invite Accept POST] Falha ao aceitar convite:", {
        code: acceptError.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível aceitar o convite agora." },
        500
      );
    }

    if (!acceptedRow) {
      return jsonNoStore(
        {
          ok: false,
          error: "Este convite não está mais disponível ou já foi aceito.",
        },
        409
      );
    }

    await admin.from("workspace_activity_log").insert({
      workspace_owner_id: share.owner_id,
      actor_id: auth.user.id,
      actor_name: actorName,
      module: "workspace",
      action: "joined",
      entity_title: "Entrou no espaço compartilhado",
      created_at: nowIso,
    });

    return jsonNoStore(
      {
        ok: true,
        inviteKind: "legacy",
        ownerId: share.owner_id,
        ownerName,
        role,
        allowedModules,
      },
      200
    );
  } catch (err) {
    console.error("[Invite Accept POST] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao aceitar convite."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao aceitar o convite." },
      500
    );
  }
}
