import { NextResponse } from "next/server";
import {
  consumePushRateLimit,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import {
  buildOAuthStateCookieHeader,
  createSignedOAuthState,
  GCAL_OAUTH_SCOPES,
  getGoogleOAuthConfig,
} from "@/lib/google-calendar/server";

const CONNECT_RATE_LIMIT_MAX = 15;
const CONNECT_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export async function GET(request: Request) {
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
      `gcal:connect:${auth.user.id}`,
      CONNECT_RATE_LIMIT_MAX,
      CONNECT_RATE_LIMIT_WINDOW_MS
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Muitas tentativas de conexão em sequência. Aguarde alguns minutos.",
        },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    const oauthConfig = getGoogleOAuthConfig();
    if (!oauthConfig) {
      console.error("[GoogleCalendar Connect] Credenciais OAuth ausentes.");
      return jsonNoStore(
        {
          ok: false,
          error: "Integração com Google Agenda não está configurada no servidor.",
        },
        503
      );
    }

    const signedState = createSignedOAuthState(auth.user.id);
    if (!signedState) {
      console.error("[GoogleCalendar Connect] Falha ao assinar state OAuth.");
      return jsonNoStore(
        {
          ok: false,
          error: "Não foi possível iniciar a autenticação com o Google.",
        },
        500
      );
    }

    const authParams = new URLSearchParams({
      client_id: oauthConfig.clientId,
      redirect_uri: oauthConfig.redirectUri,
      response_type: "code",
      scope: GCAL_OAUTH_SCOPES,
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state: signedState,
    });

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${authParams.toString()}`;
    const cookieHeader = buildOAuthStateCookieHeader(signedState, 600);

    const reqUrl = new URL(request.url);
    const wantsJson =
      reqUrl.searchParams.get("mode") === "json" ||
      (request.headers.get("accept") ?? "").includes("application/json");

    if (wantsJson) {
      return jsonNoStore(
        { ok: true, authUrl },
        200,
        { "Set-Cookie": cookieHeader }
      );
    }

    return NextResponse.redirect(authUrl, {
      status: 302,
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie": cookieHeader,
      },
    });
  } catch (err) {
    console.error("[GoogleCalendar Connect] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao iniciar OAuth."),
    });
    return jsonNoStore(
      {
        ok: false,
        error: "Erro inesperado ao iniciar conexão com o Google Agenda.",
      },
      500
    );
  }
}
