import {
  configureWebPush,
  consumePushRateLimit,
  createUserRlsClient,
  isSameOriginRequest,
  jsonNoStore,
  sendWebPushToSubscription,
  validatePushEndpoint,
  verifySupabaseBearerUser,
} from "@/lib/push/server";

const TEST_RATE_LIMIT_MAX = 5;
const TEST_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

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
    `push:test:${auth.user.id}`,
    TEST_RATE_LIMIT_MAX,
    TEST_RATE_LIMIT_WINDOW_MS
  );
  if (!rateLimit.allowed) {
    return jsonNoStore(
      {
        ok: false,
        error:
          "Limite de testes atingido. Aguarde alguns minutos antes de enviar outro.",
      },
      429,
      { "Retry-After": String(rateLimit.retryAfterSeconds) }
    );
  }

  if (!configureWebPush()) {
    return jsonNoStore(
      {
        ok: false,
        error: "Serviço de Web Push ainda não configurado no servidor.",
      },
      503
    );
  }

  let preferredEndpoint: string | null = null;
  try {
    const body: unknown = await request.json();
    if (body && typeof body === "object" && !Array.isArray(body)) {
      const rawEndpoint = (body as Record<string, unknown>).endpoint;
      if (typeof rawEndpoint === "string" && rawEndpoint.trim().length > 0) {
        preferredEndpoint = validatePushEndpoint(rawEndpoint);
      }
    }
  } catch {
    // Optional JSON body
  }

  try {
    const rlsClient = createUserRlsClient(
      auth.supabaseUrl,
      auth.supabaseAnonKey,
      auth.accessToken
    );

    const { data, error } = await rlsClient
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", auth.user.id);

    if (error) {
      return jsonNoStore(
        {
          ok: false,
          error: "Não foi possível carregar suas assinaturas de notificação.",
        },
        500
      );
    }

    const rows = Array.isArray(data) ? data : [];
    const targeted = preferredEndpoint
      ? rows.filter((row) => row.endpoint === preferredEndpoint)
      : rows;
    const targets = targeted.length > 0 ? targeted : rows;

    if (targets.length === 0) {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Nenhum dispositivo ativo encontrado. Ative as notificações primeiro.",
        },
        404
      );
    }

    let sent = 0;
    let removedExpired = 0;

    for (const row of targets) {
      const delivery = await sendWebPushToSubscription(
        {
          endpoint: row.endpoint,
          keys: {
            p256dh: row.p256dh,
            auth: row.auth,
          },
        },
        {
          title: "Creative Life",
          body: "Tudo pronto! Suas notificações estão ativas no celular.",
          url: "/",
          tag: "creative-life-test",
        }
      );

      if (delivery.ok) {
        sent += 1;
      } else if (delivery.expired) {
        removedExpired += 1;
        await rlsClient
          .from("push_subscriptions")
          .delete()
          .eq("id", row.id)
          .eq("user_id", auth.user.id);
      }
    }

    if (sent === 0) {
      return jsonNoStore(
        {
          ok: false,
          sent,
          removedExpired,
          error:
            removedExpired > 0
              ? "A assinatura deste dispositivo expirou. Ative as notificações novamente."
              : "Não foi possível entregar a notificação de teste agora.",
        },
        502
      );
    }

    return jsonNoStore(
      {
        ok: true,
        sent,
        removedExpired,
      },
      200
    );
  } catch {
    return jsonNoStore(
      {
        ok: false,
        error: "Erro inesperado ao enviar notificação de teste.",
      },
      500
    );
  }
}
