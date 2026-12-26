import {
  consumePushRateLimit,
  createUserRlsClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  normalizePushPrefs,
  normalizeTimezone,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import { DEFAULT_PUSH_PREFS } from "@/lib/push/types";

const PREFS_RATE_LIMIT_MAX = 30;
const PREFS_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return jsonNoStore(
      { ok: false, error: "Origem da requisição não autorizada." },
      403
    );
  }

  const auth = await verifySupabaseBearerUser(request);
  if (!auth.ok) return auth.response;

  const rateLimit = consumePushRateLimit(
    `push:prefs:${auth.user.id}`,
    PREFS_RATE_LIMIT_MAX,
    PREFS_RATE_LIMIT_WINDOW_MS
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
    return jsonNoStore(
      { ok: false, error: "Corpo JSON inválido." },
      400
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonNoStore(
      { ok: false, error: "Preferências inválidas." },
      400
    );
  }

  const record = body as Record<string, unknown>;
  if (
    !record.prefs ||
    typeof record.prefs !== "object" ||
    Array.isArray(record.prefs)
  ) {
    return jsonNoStore(
      { ok: false, error: "Objeto de preferências ausente." },
      400
    );
  }

  const prefs = normalizePushPrefs(record.prefs, DEFAULT_PUSH_PREFS);
  const updatePatch: Record<string, unknown> = {
    prefs,
  };

  if (typeof record.timezone === "string" && record.timezone.trim()) {
    updatePatch.timezone = normalizeTimezone(record.timezone);
  }

  try {
    const rlsClient = createUserRlsClient(
      auth.supabaseUrl,
      auth.supabaseAnonKey,
      auth.accessToken
    );

    const { error } = await rlsClient
      .from("push_subscriptions")
      .update(updatePatch)
      .eq("user_id", auth.user.id);

    if (error) {
      const message = formatServerError(
        error,
        "Não foi possível atualizar suas preferências agora."
      );
      console.error("[PATCH /api/push/preferences] Erro Supabase:", error);
      return jsonNoStore(
        {
          ok: false,
          error: message,
        },
        500
      );
    }

    return jsonNoStore({ ok: true, prefs }, 200);
  } catch (err) {
    const message = formatServerError(
      err,
      "Erro inesperado ao atualizar preferências."
    );
    console.error("[PATCH /api/push/preferences] Exceção:", err);
    return jsonNoStore(
      {
        ok: false,
        error: message,
      },
      500
    );
  }
}
