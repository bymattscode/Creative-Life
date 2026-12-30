import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  jsonNoStore,
} from "@/lib/push/server";
import {
  isValidInviteToken,
  isValidShareRole,
  type InvitePreview,
  type ShareStatus,
} from "@/lib/collaboration/types";
import {
  getClientIpFromRequest,
  isMissingTableError,
  maskEmail,
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
} from "@/lib/collaboration/server";
import {
  normalizeShareStatus,
  normalizeTeamRole,
  normalizeTeamStatus,
} from "@/lib/collaboration/team-server";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const clientIp = getClientIpFromRequest(request);
    const rateLimit = consumePushRateLimit(
      `shares:invite:preview:${clientIp}`,
      40,
      15 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Muitas consultas em sequência. Aguarde alguns minutos e tente novamente.",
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
        { ok: false, error: "Serviço temporariamente indisponível." },
        503
      );
    }

    // 1. Prioritize Team Workspace invites (public.team_members)
    const { data: teamInvite, error: teamInviteErr } = await admin
      .from("team_members")
      .select("team_id, invited_email, role, allowed_modules, status")
      .eq("invite_token", cleanToken)
      .maybeSingle();

    if (teamInviteErr && !isMissingTableError(teamInviteErr.code)) {
      console.error("[Invite Preview GET] Falha ao buscar convite de equipe:", {
        code: teamInviteErr.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível carregar este convite." },
        500
      );
    }

    if (teamInvite) {
      const { data: teamRow, error: teamRowErr } = await admin
        .from("team_workspaces")
        .select("id, name, owner_id, status")
        .eq("id", teamInvite.team_id)
        .maybeSingle();

      if (teamRowErr || !teamRow) {
        return jsonNoStore(
          { ok: false, error: "Convite não encontrado ou expirado." },
          404
        );
      }

      const profiles = await resolveUserDisplayProfiles(admin, [
        teamRow.owner_id,
      ]);
      const ownerInfo = profiles.get(teamRow.owner_id);
      const teamStatus = normalizeTeamStatus(teamRow.status);
      const rawInviteStatus = normalizeShareStatus(teamInvite.status);
      const effectiveStatus: ShareStatus =
        teamStatus === "archived" && rawInviteStatus === "pending"
          ? "revoked"
          : rawInviteStatus;

      const rawRole = normalizeTeamRole(teamInvite.role);
      const invite: InvitePreview = {
        status: effectiveStatus,
        role: rawRole === "owner" ? "admin" : rawRole,
        allowedModules: sanitizeAllowedModules(teamInvite.allowed_modules),
        ownerName: ownerInfo?.hasExplicitName
          ? ownerInfo.name
          : "Criador no Creative Life",
        ownerAvatarUrl: ownerInfo?.avatarUrl ?? null,
        teamName: teamRow.name,
        inviteKind: "team",
        requiresEmailMatch: Boolean(teamInvite.invited_email),
        maskedEmail: maskEmail(teamInvite.invited_email),
      };

      return jsonNoStore({ ok: true, invite }, 200);
    }

    // 2. Fallback to legacy workspace_shares invites
    const { data: share, error } = await admin
      .from("workspace_shares")
      .select("owner_id, member_email, role, allowed_modules, status")
      .eq("invite_token", cleanToken)
      .maybeSingle();

    if (error) {
      console.error("[Invite Preview GET] Falha ao buscar convite:", {
        code: error.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível carregar este convite." },
        500
      );
    }

    if (!share) {
      return jsonNoStore(
        { ok: false, error: "Convite não encontrado ou expirado." },
        404
      );
    }

    const profiles = await resolveUserDisplayProfiles(admin, [share.owner_id]);
    const ownerInfo = profiles.get(share.owner_id);

    const invite: InvitePreview = {
      status: (share.status as ShareStatus) || "pending",
      role: isValidShareRole(share.role) ? share.role : "viewer",
      allowedModules: sanitizeAllowedModules(share.allowed_modules),
      ownerName: ownerInfo?.hasExplicitName
        ? ownerInfo.name
        : "Criador no Creative Life",
      ownerAvatarUrl: ownerInfo?.avatarUrl ?? null,
      teamName: null,
      inviteKind: "legacy",
      requiresEmailMatch: Boolean(share.member_email),
      maskedEmail: maskEmail(share.member_email),
    };

    return jsonNoStore({ ok: true, invite }, 200);
  } catch (err) {
    console.error("[Invite Preview GET] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao consultar convite."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao carregar convite." },
      500
    );
  }
}
