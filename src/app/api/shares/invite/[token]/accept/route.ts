import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import {
  isValidInviteToken,
  isValidShareRole,
  type ShareRole,
} from "@/lib/collaboration/types";
import {
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
} from "@/lib/collaboration/server";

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
    const ownerName = profiles.get(share.owner_id)?.name ?? "Espaço compartilhado";
    const actorName = profiles.get(auth.user.id)?.name ?? "Colaborador";
    const role: ShareRole = isValidShareRole(share.role) ? share.role : "viewer";
    const allowedModules = sanitizeAllowedModules(share.allowed_modules);

    // Idempotent accept if this same user already accepted this invite
    if (share.status === "accepted") {
      if (share.member_id === auth.user.id) {
        return jsonNoStore(
          {
            ok: true,
            alreadyAccepted: true,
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

    // Enforce email restriction when invite was sent to a specific email
    const callerEmail = auth.user.email?.trim().toLowerCase() ?? "";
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

    const nowIso = new Date().toISOString();

    // Check if caller already has another accepted share for this same owner
    const { data: existingAccepted } = await admin
      .from("workspace_shares")
      .select("id, role, allowed_modules")
      .eq("owner_id", share.owner_id)
      .eq("member_id", auth.user.id)
      .eq("status", "accepted")
      .maybeSingle();

    if (existingAccepted) {
      // Atomically consume pending invite BEFORE mutating existingAccepted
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
          ownerId: share.owner_id,
          ownerName,
          role: mergedRole,
          allowedModules: mergedModules,
        },
        200
      );
    }

    // Atomic status transition pending -> accepted (prevents race/double redemption)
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

    // Best-effort log entry in workspace_activity_log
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
