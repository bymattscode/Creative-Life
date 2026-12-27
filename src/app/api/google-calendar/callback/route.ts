import { NextResponse } from "next/server";
import {
  createAdminSupabaseClient,
  formatServerError,
} from "@/lib/push/server";
import {
  buildOAuthStateCookieHeader,
  GCAL_OAUTH_STATE_COOKIE,
  getGoogleOAuthConfig,
  getGoogleTokenRecord,
  getSafeAppOrigin,
  GOOGLE_FETCH_TIMEOUT_MS,
  parseCookieValue,
  verifySignedOAuthState,
} from "@/lib/google-calendar/server";

function redirectWithClearedCookie(origin: string, status: "connected" | "error") {
  const clearCookie = buildOAuthStateCookieHeader("", 0);
  return NextResponse.redirect(`${origin}/?gcal=${status}`, {
    status: 302,
    headers: {
      "Cache-Control": "no-store",
      "Set-Cookie": clearCookie,
    },
  });
}

export async function GET(request: Request) {
  const origin = getSafeAppOrigin(request);

  try {
    const reqUrl = new URL(request.url);
    const oauthError = reqUrl.searchParams.get("error");
    const code = reqUrl.searchParams.get("code")?.trim() ?? "";
    const stateParam = reqUrl.searchParams.get("state");
    const cookieValue = parseCookieValue(
      request.headers.get("cookie"),
      GCAL_OAUTH_STATE_COOKIE
    );

    if (oauthError) {
      console.error("[GoogleCalendar Callback] Google retornou erro OAuth:", {
        oauthError,
      });
      return redirectWithClearedCookie(origin, "error");
    }

    const verifiedState = verifySignedOAuthState(stateParam, cookieValue);
    if (!verifiedState.ok) {
      console.error("[GoogleCalendar Callback] Validação de state falhou:", {
        reason: verifiedState.reason,
      });
      return redirectWithClearedCookie(origin, "error");
    }

    if (!code) {
      console.error("[GoogleCalendar Callback] Código OAuth ausente.");
      return redirectWithClearedCookie(origin, "error");
    }

    const oauthConfig = getGoogleOAuthConfig();
    if (!oauthConfig) {
      console.error("[GoogleCalendar Callback] Configuração OAuth ausente.");
      return redirectWithClearedCookie(origin, "error");
    }

    const adminClient = createAdminSupabaseClient();
    if (!adminClient) {
      console.error(
        "[GoogleCalendar Callback] Cliente administrativo Supabase indisponível."
      );
      return redirectWithClearedCookie(origin, "error");
    }

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        code,
        client_id: oauthConfig.clientId,
        client_secret: oauthConfig.clientSecret,
        redirect_uri: oauthConfig.redirectUri,
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    });

    const tokenJson = (await tokenRes.json().catch(() => null)) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
    } | null;

    if (!tokenRes.ok || !tokenJson?.access_token) {
      console.error("[GoogleCalendar Callback] Falha na troca de código:", {
        status: tokenRes.status,
        googleError: tokenJson?.error ?? "UNKNOWN",
      });
      return redirectWithClearedCookie(origin, "error");
    }

    let googleEmail: string | null = null;
    try {
      const userInfoRes = await fetch(
        "https://www.googleapis.com/oauth2/v2/userinfo",
        {
          headers: {
            Authorization: `Bearer ${tokenJson.access_token}`,
          },
          signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
        }
      );
      if (userInfoRes.ok) {
        const userInfo = (await userInfoRes.json().catch(() => null)) as {
          email?: string;
        } | null;
        if (typeof userInfo?.email === "string" && userInfo.email.trim()) {
          googleEmail = userInfo.email.trim();
        }
      }
    } catch (infoErr) {
      console.error("[GoogleCalendar Callback] Falha ao ler userinfo:", {
        message: formatServerError(infoErr, "Erro ao buscar e-mail Google."),
      });
    }

    const existingRecord = await getGoogleTokenRecord(
      adminClient,
      verifiedState.userId
    );
    const sameGoogleAccount =
      !existingRecord?.google_email ||
      !googleEmail ||
      existingRecord.google_email.toLowerCase() === googleEmail.toLowerCase();
    const resolvedRefreshToken =
      tokenJson.refresh_token ||
      (sameGoogleAccount ? existingRecord?.refresh_token || null : null);

    const expiresInSec =
      typeof tokenJson.expires_in === "number" && tokenJson.expires_in > 0
        ? tokenJson.expires_in
        : 3600;
    const tokenExpiryIso = new Date(
      Date.now() + expiresInSec * 1000
    ).toISOString();
    const nowIso = new Date().toISOString();

    const { error: upsertError } = await adminClient
      .from("google_calendar_tokens")
      .upsert(
        {
          user_id: verifiedState.userId,
          google_email: googleEmail ?? existingRecord?.google_email ?? null,
          access_token: tokenJson.access_token,
          refresh_token: resolvedRefreshToken,
          token_expiry: tokenExpiryIso,
          sync_enabled: existingRecord?.sync_enabled ?? true,
          updated_at: nowIso,
        },
        { onConflict: "user_id" }
      );

    if (upsertError) {
      console.error("[GoogleCalendar Callback] Falha ao salvar tokens:", {
        code: upsertError.code,
        message: upsertError.message,
      });
      return redirectWithClearedCookie(origin, "error");
    }

    return redirectWithClearedCookie(origin, "connected");
  } catch (err) {
    console.error("[GoogleCalendar Callback] Exceção inesperada:", {
      message: formatServerError(err, "Erro no callback OAuth."),
    });
    return redirectWithClearedCookie(origin, "error");
  }
}
