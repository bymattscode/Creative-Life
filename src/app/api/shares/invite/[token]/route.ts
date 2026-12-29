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
  maskEmail,
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
} from "@/lib/collaboration/server";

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
