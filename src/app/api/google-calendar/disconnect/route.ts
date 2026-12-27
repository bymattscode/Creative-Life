import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import {
  getGoogleTokenRecord,
  GOOGLE_FETCH_TIMEOUT_MS,
} from "@/lib/google-calendar/server";

const DISCONNECT_LIMIT_MAX = 15;
const DISCONNECT_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export async function DELETE(request: Request) {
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
      `gcal:disconnect:${auth.user.id}`,
      DISCONNECT_LIMIT_MAX,
      DISCONNECT_LIMIT_WINDOW_MS
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        {
          ok: false,
          error: "Muitas tentativas em sequência. Aguarde alguns instantes.",
        },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    const adminClient = createAdminSupabaseClient();
    if (!adminClient) {
      return jsonNoStore(
        { ok: false, error: "Serviço administrativo indisponível." },
        503
      );
    }

    const existing = await getGoogleTokenRecord(adminClient, auth.user.id);
    const tokenToRevoke = existing?.refresh_token || existing?.access_token;

    if (tokenToRevoke) {
      try {
        await fetch("https://oauth2.googleapis.com/revoke", {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({ token: tokenToRevoke }),
          signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
        });
      } catch (revokeErr) {
        console.error(
          "[GoogleCalendar Disconnect] Falha best-effort ao revogar token:",
          {
            message: formatServerError(revokeErr, "Erro ao revogar token."),
          }
        );
      }
    }

    const { error: deleteError } = await adminClient
      .from("google_calendar_tokens")
      .delete()
      .eq("user_id", auth.user.id);

    if (deleteError) {
      console.error("[GoogleCalendar Disconnect] Falha ao remover linha:", {
        code: deleteError.code,
        message: deleteError.message,
      });
      return jsonNoStore(
        {
          ok: false,
          error: "Não foi possível desconectar o Google Agenda agora.",
        },
        500
      );
    }

    return jsonNoStore({ ok: true }, 200);
  } catch (err) {
    console.error("[GoogleCalendar Disconnect] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao desconectar."),
    });
    return jsonNoStore(
      {
        ok: false,
        error: "Erro inesperado ao desconectar o Google Agenda.",
      },
      500
    );
  }
}
