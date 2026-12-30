import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getGoogleTokenRecord } from "@/lib/google-calendar/server";

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const IP_RATE_LIMIT_MAX = 5;
const USER_RATE_LIMIT_MAX = 3;
const MAX_RATE_LIMIT_ENTRIES = 2000;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitBucket>();

function pruneExpiredBuckets(now: number): void {
  for (const [key, bucket] of rateLimitStore.entries()) {
    if (bucket.resetAt <= now) {
      rateLimitStore.delete(key);
    }
  }
  while (rateLimitStore.size > MAX_RATE_LIMIT_ENTRIES) {
    const oldestKey = rateLimitStore.keys().next().value;
    if (oldestKey === undefined) break;
    rateLimitStore.delete(oldestKey);
  }
}

function consumeRateLimit(
  key: string,
  maxRequests: number
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const now = Date.now();
  pruneExpiredBuckets(now);

  const existing = rateLimitStore.get(key);
  if (!existing || existing.resetAt <= now) {
    rateLimitStore.set(key, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });
    return { allowed: true };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((existing.resetAt - now) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  existing.count += 1;
  return { allowed: true };
}

function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function isSameOriginRequest(request: Request): boolean {
  const secFetchSite = request.headers
    .get("sec-fetch-site")
    ?.trim()
    .toLowerCase();
  if (
    secFetchSite &&
    secFetchSite !== "same-origin" &&
    secFetchSite !== "none"
  ) {
    return false;
  }

  const originHeader = request.headers.get("origin")?.trim();
  if (!originHeader) {
    return true;
  }

  let normalizedOrigin: string;
  try {
    normalizedOrigin = new URL(originHeader).origin;
  } catch {
    return false;
  }

  const allowedOrigins = new Set<string>();
  let fallbackProto = "https";

  try {
    const reqUrl = new URL(request.url);
    allowedOrigins.add(reqUrl.origin);
    fallbackProto = reqUrl.protocol.replace(":", "");
  } catch {
    // Ignore malformed request.url fallback
  }

  const isVercel = process.env.VERCEL === "1";
  const forwardedProto = isVercel
    ? request.headers
        .get("x-forwarded-proto")
        ?.split(",")[0]
        ?.trim()
        .toLowerCase()
    : undefined;
  const proto =
    forwardedProto === "http" || forwardedProto === "https"
      ? forwardedProto
      : fallbackProto;

  if (isVercel) {
    const forwardedHost = request.headers
      .get("x-forwarded-host")
      ?.split(",")[0]
      ?.trim();
    if (forwardedHost) {
      try {
        allowedOrigins.add(new URL(`${proto}://${forwardedHost}`).origin);
      } catch {
        // Ignore malformed forwarded host
      }
    }
  }

  const hostHeader = request.headers.get("host")?.split(",")[0]?.trim();
  if (hostHeader) {
    try {
      allowedOrigins.add(new URL(`${proto}://${hostHeader}`).origin);
    } catch {
      // Ignore malformed host header
    }
  }

  return allowedOrigins.has(normalizedOrigin);
}

function isValidSupabaseUrl(rawUrl: string | undefined): rawUrl is string {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") return true;
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+([^\s]+)$/i.exec(authHeader.trim());
  return match?.[1] ?? null;
}

function jsonNoStore(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return jsonNoStore(
      { ok: false, error: "Origem da requisição não autorizada." },
      403
    );
  }

  const clientIp = getClientIp(request);
  const ipLimit = consumeRateLimit(`ip:${clientIp}`, IP_RATE_LIMIT_MAX);
  if (!ipLimit.allowed) {
    return jsonNoStore(
      {
        ok: false,
        error:
          "Muitas tentativas em sequência. Aguarde alguns minutos antes de tentar novamente.",
      },
      429,
      { "Retry-After": String(ipLimit.retryAfterSeconds) }
    );
  }

  const accessToken = extractBearerToken(request.headers.get("authorization"));
  if (!accessToken) {
    return jsonNoStore(
      { ok: false, error: "Sessão ausente ou inválida." },
      401
    );
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

    if (!isValidSupabaseUrl(supabaseUrl) || !supabaseAnonKey) {
      return jsonNoStore(
        { ok: false, error: "Serviço de autenticação não configurado." },
        503
      );
    }

    // Strictly verify the caller via Supabase Auth (never trust client-supplied userId)
    const verifierClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data: userData, error: verifyError } =
      await verifierClient.auth.getUser(accessToken);

    const verifiedUser = userData?.user ?? null;
    if (verifyError || !verifiedUser) {
      return jsonNoStore(
        {
          ok: false,
          error: "Sessão expirada ou inválida. Entre novamente e tente de novo.",
        },
        401
      );
    }

    const userLimit = consumeRateLimit(
      `user:${verifiedUser.id}`,
      USER_RATE_LIMIT_MAX
    );
    if (!userLimit.allowed) {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Muitas tentativas de exclusão em sequência. Aguarde alguns minutos e tente novamente.",
        },
        429,
        { "Retry-After": String(userLimit.retryAfterSeconds) }
      );
    }

    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (serviceRoleKey) {
      const adminClient = createClient(supabaseUrl, serviceRoleKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });

      // Clean up push subscriptions and revoke/delete Google Calendar tokens first
      await adminClient
        .from("push_subscriptions")
        .delete()
        .eq("user_id", verifiedUser.id);

      const gcalTokenRecord = await getGoogleTokenRecord(
        adminClient,
        verifiedUser.id
      );
      const tokenToRevoke =
        gcalTokenRecord?.refresh_token || gcalTokenRecord?.access_token;
      if (tokenToRevoke) {
        try {
          await fetch("https://oauth2.googleapis.com/revoke", {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({ token: tokenToRevoke }),
            signal: AbortSignal.timeout(4000),
          });
        } catch {
          // Best-effort OAuth revocation must never block account deletion
        }
      }

      await adminClient
        .from("google_calendar_tokens")
        .delete()
        .eq("user_id", verifiedUser.id);

      // Clean up user_profiles row (ignore gracefully if migration not yet applied)
      await adminClient
        .from("user_profiles")
        .delete()
        .eq("user_id", verifiedUser.id);

      // Clean up collaboration shares (as owner, member, or pending email invite) and activity logs
      await adminClient
        .from("workspace_shares")
        .delete()
        .eq("owner_id", verifiedUser.id);

      await adminClient
        .from("workspace_shares")
        .delete()
        .eq("member_id", verifiedUser.id);

      const normalizedVerifiedEmail = verifiedUser.email?.trim().toLowerCase();
      if (normalizedVerifiedEmail) {
        await adminClient
          .from("workspace_shares")
          .delete()
          .eq("member_email", normalizedVerifiedEmail)
          .is("member_id", null);
      }

      await adminClient
        .from("workspace_activity_log")
        .delete()
        .eq("workspace_owner_id", verifiedUser.id);

      await adminClient
        .from("workspace_activity_log")
        .delete()
        .eq("actor_id", verifiedUser.id);

      // Clean up isolated team workspaces, memberships, pending invites and activity logs
      // (gracefully ignores 42P01/PGRST205 if migration 0007 is not yet applied)
      await adminClient
        .from("team_workspaces")
        .delete()
        .eq("owner_id", verifiedUser.id);

      await adminClient
        .from("team_members")
        .delete()
        .eq("user_id", verifiedUser.id);

      if (normalizedVerifiedEmail) {
        await adminClient
          .from("team_members")
          .delete()
          .eq("invited_email", normalizedVerifiedEmail)
          .is("user_id", null);
      }

      await adminClient
        .from("team_activity_log")
        .delete()
        .eq("actor_id", verifiedUser.id);

      const { error: workspaceError } = await adminClient
        .from("user_workspace")
        .delete()
        .eq("user_id", verifiedUser.id);

      if (workspaceError) {
        return jsonNoStore(
          {
            ok: false,
            error: "Não foi possível apagar os dados do workspace no momento.",
          },
          500
        );
      }

      const { error: deleteUserError } =
        await adminClient.auth.admin.deleteUser(verifiedUser.id);

      if (deleteUserError) {
        return jsonNoStore(
          {
            ok: false,
            error:
              "Seus dados foram apagados, mas não foi possível remover o registro de autenticação agora.",
          },
          500
        );
      }

      return jsonNoStore(
        {
          ok: true,
          deletedWorkspace: true,
          deletedAuthUser: true,
        },
        200
      );
    }

    // Fail closed in production so auth.users PII is never silently left behind
    if (process.env.NODE_ENV === "production") {
      return jsonNoStore(
        {
          ok: false,
          error:
            "A exclusão automática está temporariamente indisponível. Solicite a exclusão definitiva pelo e-mail de privacidade.",
        },
        503
      );
    }

    // Non-production fallback: delete user_workspace under RLS
    const rlsClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    });

    // Clean up push subscriptions and user profile under RLS (ignore gracefully if migration not applied locally)
    await rlsClient
      .from("push_subscriptions")
      .delete()
      .eq("user_id", verifiedUser.id);

    await rlsClient
      .from("user_profiles")
      .delete()
      .eq("user_id", verifiedUser.id);

    await rlsClient
      .from("workspace_shares")
      .delete()
      .eq("owner_id", verifiedUser.id);

    await rlsClient
      .from("workspace_shares")
      .delete()
      .eq("member_id", verifiedUser.id);

    const { error: rlsDeleteError } = await rlsClient
      .from("user_workspace")
      .delete()
      .eq("user_id", verifiedUser.id);

    if (rlsDeleteError) {
      return jsonNoStore(
        {
          ok: false,
          error: "Não foi possível apagar os dados do workspace no momento.",
        },
        500
      );
    }

    return jsonNoStore(
      {
        ok: true,
        deletedWorkspace: true,
        deletedAuthUser: false,
        message:
          "Os dados do workspace foram apagados. Em ambiente local sem chave administrativa, o registro de autenticação permanece ativo.",
      },
      200
    );
  } catch {
    return jsonNoStore(
      { ok: false, error: "Não foi possível processar a exclusão no momento." },
      500
    );
  }
}
