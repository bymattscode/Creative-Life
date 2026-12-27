import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import { isGoogleCalendarConfigured } from "@/lib/google-calendar/server";

const STATUS_PATCH_LIMIT_MAX = 30;
const STATUS_PATCH_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export async function GET(request: Request) {
  try {
    const auth = await verifySupabaseBearerUser(request);
    if (!auth.ok) return auth.response;

    const configured = isGoogleCalendarConfigured();
    const adminClient = createAdminSupabaseClient();

    if (!adminClient) {
      return jsonNoStore(
        {
          ok: true,
          configured: false,
          connected: false,
          googleEmail: null,
          syncEnabled: false,
          lastSyncedAt: null,
        },
        200
      );
    }

    const { data, error } = await adminClient
      .from("google_calendar_tokens")
      .select("google_email, sync_enabled, last_synced_at")
      .eq("user_id", auth.user.id)
      .maybeSingle();

    if (error && error.code !== "PGRST116") {
      console.error("[GoogleCalendar Status GET] Erro ao consultar tabela:", {
        code: error.code,
        message: error.message,
      });
      return jsonNoStore(
        {
          ok: false,
          error: "Não foi possível consultar o status do Google Agenda.",
        },
        500
      );
    }

    if (!data) {
      return jsonNoStore(
        {
          ok: true,
          configured,
          connected: false,
          googleEmail: null,
          syncEnabled: false,
          lastSyncedAt: null,
        },
        200
      );
    }

    return jsonNoStore(
      {
        ok: true,
        configured,
        connected: true,
        googleEmail:
          typeof data.google_email === "string" ? data.google_email : null,
        syncEnabled: Boolean(data.sync_enabled),
        lastSyncedAt:
          typeof data.last_synced_at === "string" ? data.last_synced_at : null,
      },
      200
    );
  } catch (err) {
    console.error("[GoogleCalendar Status GET] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao consultar status."),
    });
    return jsonNoStore(
      {
        ok: false,
        error: "Erro inesperado ao consultar o status do Google Agenda.",
      },
      500
    );
  }
}

export async function PATCH(request: Request) {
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
      `gcal:status:${auth.user.id}`,
      STATUS_PATCH_LIMIT_MAX,
      STATUS_PATCH_LIMIT_WINDOW_MS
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonNoStore({ ok: false, error: "Corpo JSON inválido." }, 400);
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      typeof (body as Record<string, unknown>).syncEnabled !== "boolean"
    ) {
      return jsonNoStore(
        { ok: false, error: "Informe syncEnabled como booleano." },
        400
      );
    }

    const syncEnabled = (body as { syncEnabled: boolean }).syncEnabled;
    const adminClient = createAdminSupabaseClient();
    if (!adminClient) {
      return jsonNoStore(
        { ok: false, error: "Serviço administrativo indisponível." },
        503
      );
    }

    const { data, error } = await adminClient
      .from("google_calendar_tokens")
      .update({
        sync_enabled: syncEnabled,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", auth.user.id)
      .select("sync_enabled")
      .maybeSingle();

    if (error) {
      console.error("[GoogleCalendar Status PATCH] Erro ao atualizar:", {
        code: error.code,
        message: error.message,
      });
      return jsonNoStore(
        {
          ok: false,
          error: "Não foi possível atualizar a sincronização automática.",
        },
        500
      );
    }

    if (!data) {
      return jsonNoStore(
        { ok: false, error: "Google Agenda não está conectado." },
        404
      );
    }

    return jsonNoStore(
      { ok: true, syncEnabled: Boolean(data.sync_enabled) },
      200
    );
  } catch (err) {
    console.error("[GoogleCalendar Status PATCH] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao atualizar status."),
    });
    return jsonNoStore(
      {
        ok: false,
        error: "Erro inesperado ao atualizar preferência de sincronização.",
      },
      500
    );
  }
}
