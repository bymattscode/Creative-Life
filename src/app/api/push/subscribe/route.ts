import {
  consumePushRateLimit,
  createUserRlsClient,
  formatServerError,
  isSameOriginRequest,
  isWebPushServerConfigured,
  jsonNoStore,
  normalizePushPrefs,
  normalizeTimezone,
  validatePushEndpoint,
  validatePushSubscriptionInput,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import { DEFAULT_PUSH_PREFS } from "@/lib/push/types";

const SUBSCRIBE_RATE_LIMIT_MAX = 20;
const SUBSCRIBE_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_SUBSCRIPTIONS_PER_USER = 10;

export async function GET(request: Request) {
  const auth = await verifySupabaseBearerUser(request);
  if (!auth.ok) return auth.response;

  try {
    const rlsClient = createUserRlsClient(
      auth.supabaseUrl,
      auth.supabaseAnonKey,
      auth.accessToken
    );

    const { data, error } = await rlsClient
      .from("push_subscriptions")
      .select("endpoint, prefs, timezone")
      .eq("user_id", auth.user.id);

    if (error) {
      const message = formatServerError(
        error,
        "Não foi possível consultar o status das notificações."
      );
      console.error("[GET /api/push/subscribe] Erro Supabase:", error);
      return jsonNoStore(
        {
          ok: false,
          error: message,
        },
        500
      );
    }

    const rows = Array.isArray(data) ? data : [];
    const requestedEndpoint =
      request.headers.get("x-push-endpoint")?.trim() || null;

    const matchedRow = requestedEndpoint
      ? rows.find((row) => row.endpoint === requestedEndpoint)
      : undefined;

    const referenceRow = matchedRow ?? rows[0];
    const prefs = normalizePushPrefs(referenceRow?.prefs, DEFAULT_PUSH_PREFS);

    return jsonNoStore(
      {
        ok: true,
        configured: isWebPushServerConfigured(),
        subscriptionsCount: rows.length,
        endpointRegistered: Boolean(matchedRow),
        prefs,
      },
      200
    );
  } catch (err) {
    const message = formatServerError(
      err,
      "Erro inesperado ao consultar notificações."
    );
    console.error("[GET /api/push/subscribe] Exceção:", err);
    return jsonNoStore(
      {
        ok: false,
        error: message,
      },
      500
    );
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return jsonNoStore(
      { ok: false, error: "Origem da requisição não autorizada." },
      403
    );
  }

  const auth = await verifySupabaseBearerUser(request);
  if (!auth.ok) return auth.response;

  const rateLimit = consumePushRateLimit(
    `push:subscribe:${auth.user.id}`,
    SUBSCRIBE_RATE_LIMIT_MAX,
    SUBSCRIBE_RATE_LIMIT_WINDOW_MS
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
      { ok: false, error: "Dados de assinatura inválidos." },
      400
    );
  }

  const record = body as Record<string, unknown>;
  const subscription = validatePushSubscriptionInput(record.subscription);
  if (!subscription) {
    return jsonNoStore(
      { ok: false, error: "Assinatura Web Push inválida ou insegura." },
      400
    );
  }

  const prefs = normalizePushPrefs(record.prefs, DEFAULT_PUSH_PREFS);
  const timezone = normalizeTimezone(record.timezone);

  try {
    const rlsClient = createUserRlsClient(
      auth.supabaseUrl,
      auth.supabaseAnonKey,
      auth.accessToken
    );

    const { data: existing, error: selectError } = await rlsClient
      .from("push_subscriptions")
      .select("id")
      .eq("user_id", auth.user.id)
      .eq("endpoint", subscription.endpoint)
      .maybeSingle();

    if (selectError && selectError.code !== "PGRST116") {
      const message = formatServerError(
        selectError,
        "Não foi possível salvar a assinatura de notificações."
      );
      console.error("[POST /api/push/subscribe] Erro no select:", selectError);
      return jsonNoStore(
        {
          ok: false,
          error: message,
        },
        500
      );
    }

    if (existing?.id) {
      const { error: updateError } = await rlsClient
        .from("push_subscriptions")
        .update({
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
          prefs,
          timezone,
        })
        .eq("id", existing.id)
        .eq("user_id", auth.user.id);

      if (updateError) {
        const message = formatServerError(
          updateError,
          "Não foi possível atualizar a assinatura de notificações."
        );
        console.error("[POST /api/push/subscribe] Erro no update:", updateError);
        return jsonNoStore(
          {
            ok: false,
            error: message,
          },
          500
        );
      }
    } else {
      // Enforce maximum 10 subscriptions per user
      const { data: existingRows, error: listError } = await rlsClient
        .from("push_subscriptions")
        .select("id")
        .eq("user_id", auth.user.id);

      if (listError) {
        console.error("[POST /api/push/subscribe] Erro ao listar limite:", listError);
      }

      const currentRows = Array.isArray(existingRows) ? existingRows : [];
      if (currentRows.length >= MAX_SUBSCRIPTIONS_PER_USER) {
        const overflowCount =
          currentRows.length - (MAX_SUBSCRIPTIONS_PER_USER - 1);
        const idsToRemove = currentRows
          .slice(0, overflowCount)
          .map((row) => row.id)
          .filter((id): id is string => typeof id === "string");
        if (idsToRemove.length > 0) {
          await rlsClient
            .from("push_subscriptions")
            .delete()
            .eq("user_id", auth.user.id)
            .in("id", idsToRemove);
        }
      }

      const { error: insertError } = await rlsClient
        .from("push_subscriptions")
        .insert({
          user_id: auth.user.id,
          endpoint: subscription.endpoint,
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
          prefs,
          timezone,
          last_notified: {},
        });

      if (insertError) {
        const message = formatServerError(
          insertError,
          "Não foi possível registrar este dispositivo."
        );
        console.error("[POST /api/push/subscribe] Erro no insert:", insertError);
        return jsonNoStore(
          {
            ok: false,
            error: message,
          },
          500
        );
      }
    }

    return jsonNoStore(
      {
        ok: true,
        prefs,
        timezone,
      },
      200
    );
  } catch (err) {
    const message = formatServerError(
      err,
      "Erro inesperado ao ativar notificações."
    );
    console.error("[POST /api/push/subscribe] Exceção:", err);
    return jsonNoStore(
      {
        ok: false,
        error: message,
      },
      500
    );
  }
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return jsonNoStore(
      { ok: false, error: "Origem da requisição não autorizada." },
      403
    );
  }

  const auth = await verifySupabaseBearerUser(request);
  if (!auth.ok) return auth.response;

  const rateLimit = consumePushRateLimit(
    `push:unsubscribe:${auth.user.id}`,
    SUBSCRIBE_RATE_LIMIT_MAX,
    SUBSCRIBE_RATE_LIMIT_WINDOW_MS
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

  let rawEndpoint: unknown = request.headers.get("x-push-endpoint")?.trim();
  if (!rawEndpoint) {
    try {
      const body: unknown = await request.json();
      if (body && typeof body === "object" && !Array.isArray(body)) {
        rawEndpoint = (body as Record<string, unknown>).endpoint;
      }
    } catch {
      // Optional JSON body
    }
  }

  const endpoint =
    typeof rawEndpoint === "string" && rawEndpoint.trim().length > 0
      ? validatePushEndpoint(rawEndpoint)
      : null;

  if (
    typeof rawEndpoint === "string" &&
    rawEndpoint.trim().length > 0 &&
    !endpoint
  ) {
    return jsonNoStore(
      { ok: false, error: "Endpoint de notificação inválido." },
      400
    );
  }

  try {
    const rlsClient = createUserRlsClient(
      auth.supabaseUrl,
      auth.supabaseAnonKey,
      auth.accessToken
    );

    const query = rlsClient
      .from("push_subscriptions")
      .delete()
      .eq("user_id", auth.user.id);

    const { error } = endpoint ? await query.eq("endpoint", endpoint) : await query;

    if (error) {
      const message = formatServerError(
        error,
        "Não foi possível desativar as notificações agora."
      );
      console.error("[DELETE /api/push/subscribe] Erro Supabase:", error);
      return jsonNoStore(
        {
          ok: false,
          error: message,
        },
        500
      );
    }

    return jsonNoStore({ ok: true }, 200);
  } catch (err) {
    const message = formatServerError(
      err,
      "Erro inesperado ao remover assinatura de notificações."
    );
    console.error("[DELETE /api/push/subscribe] Exceção:", err);
    return jsonNoStore(
      {
        ok: false,
        error: message,
      },
      500
    );
  }
}
