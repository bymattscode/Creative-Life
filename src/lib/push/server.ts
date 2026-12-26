import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import * as webpush from "web-push";
import { LEGAL_CONTACT_EMAIL } from "@/config/legal";
import {
  DEFAULT_PUSH_PREFS,
  type PushNotificationPayload,
  type PushPrefs,
  type SerializedPushSubscription,
} from "./types";

const MAX_RATE_LIMIT_ENTRIES = 2000;
const IPV4_LITERAL_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const BASE64URL_RE = /^[A-Za-z0-9+/_-]+={0,2}$/;

const ALLOWED_PUSH_EXACT_HOSTS = new Set(["fcm.googleapis.com"]);
const ALLOWED_PUSH_HOST_SUFFIXES = [
  ".push.apple.com",
  ".push.services.mozilla.com",
  ".notify.windows.com",
  ".push.samsungosp.com",
];

function isAllowedPushHostname(hostname: string): boolean {
  if (ALLOWED_PUSH_EXACT_HOSTS.has(hostname)) {
    return true;
  }
  return ALLOWED_PUSH_HOST_SUFFIXES.some(
    (suffix) => hostname.endsWith(suffix) && hostname.length > suffix.length
  );
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const pushRateLimitStore = new Map<string, RateLimitBucket>();

function pruneExpiredBuckets(now: number): void {
  for (const [key, bucket] of pushRateLimitStore.entries()) {
    if (bucket.resetAt <= now) {
      pushRateLimitStore.delete(key);
    }
  }
  while (pushRateLimitStore.size > MAX_RATE_LIMIT_ENTRIES) {
    const oldestKey = pushRateLimitStore.keys().next().value;
    if (oldestKey === undefined) break;
    pushRateLimitStore.delete(oldestKey);
  }
}

export function consumePushRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const now = Date.now();
  pruneExpiredBuckets(now);

  const existing = pushRateLimitStore.get(key);
  if (!existing || existing.resetAt <= now) {
    pushRateLimitStore.set(key, {
      count: 1,
      resetAt: now + windowMs,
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

export function jsonNoStore(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+([^\s]+)$/i.exec(authHeader.trim());
  return match?.[1] ?? null;
}

export function isSameOriginRequest(request: Request): boolean {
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
    // Ignore malformed request.url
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

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function formatServerError(err: unknown, fallback: string): string {
  if (!err) return fallback;
  if (typeof err === "object") {
    const record = err as Record<string, unknown>;
    const code = typeof record.code === "string" ? record.code.trim() : "";
    const message =
      typeof record.message === "string" ? record.message.trim() : "";
    const hint = typeof record.hint === "string" ? record.hint.trim() : "";
    if (message) {
      const prefix = code ? `[${code}] ` : "";
      const suffix = hint ? ` (${hint})` : "";
      return `${prefix}${message}${suffix}`;
    }
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message.trim();
  }
  if (typeof err === "string" && err.trim()) {
    return err.trim();
  }
  return fallback;
}

function isValidSupabaseUrl(rawUrl: string | undefined): rawUrl is string {
  const trimmed = cleanEnvValue(rawUrl);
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

export type VerifiedBearerResult =
  | {
      ok: true;
      user: User;
      accessToken: string;
      supabaseUrl: string;
      supabaseAnonKey: string;
    }
  | {
      ok: false;
      response: NextResponse;
    };

export async function verifySupabaseBearerUser(
  request: Request
): Promise<VerifiedBearerResult> {
  const accessToken = extractBearerToken(request.headers.get("authorization"));
  if (!accessToken) {
    return {
      ok: false,
      response: jsonNoStore(
        { ok: false, error: "Sessão ausente ou inválida." },
        401
      ),
    };
  }

  const supabaseUrl = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const supabaseAnonKey = cleanEnvValue(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  if (!isValidSupabaseUrl(supabaseUrl) || !supabaseAnonKey) {
    console.error("[Push Auth] NEXT_PUBLIC_SUPABASE_URL ou NEXT_PUBLIC_SUPABASE_ANON_KEY ausente/inválida.");
    return {
      ok: false,
      response: jsonNoStore(
        { ok: false, error: "Serviço de autenticação não configurado." },
        503
      ),
    };
  }

  const verifierClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data, error } = await verifierClient.auth.getUser(accessToken);
  const verifiedUser = data?.user ?? null;

  if (error || !verifiedUser) {
    console.error("[Push Auth] Falha ao validar sessão Supabase:", {
      code: error?.code ?? "AUTH_INVALID",
      message: error?.message ?? "Usuário não encontrado para o token informado.",
    });
    return {
      ok: false,
      response: jsonNoStore(
        {
          ok: false,
          error: "Sessão expirada ou inválida. Entre novamente e tente de novo.",
        },
        401
      ),
    };
  }

  return {
    ok: true,
    user: verifiedUser,
    accessToken,
    supabaseUrl,
    supabaseAnonKey,
  };
}

export function createUserRlsClient(
  supabaseUrl: string,
  supabaseAnonKey: string,
  accessToken: string
): SupabaseClient {
  return createClient(supabaseUrl, supabaseAnonKey, {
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
}

export function createAdminSupabaseClient(): SupabaseClient | null {
  const supabaseUrl = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const serviceRoleKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!isValidSupabaseUrl(supabaseUrl) || !serviceRoleKey) {
    console.error(
      "[Push Admin] NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausente/inválida."
    );
    return null;
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function validatePushEndpoint(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.port !== "") return null;
    if (parsed.username || parsed.password) return null;

    const hostname = parsed.hostname.toLowerCase();
    if (
      !hostname ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "127.0.0.1" ||
      hostname === "[::1]" ||
      hostname === "::1" ||
      hostname.startsWith("[") ||
      hostname.includes(":") ||
      IPV4_LITERAL_RE.test(hostname) ||
      !isAllowedPushHostname(hostname)
    ) {
      return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

export function validatePushSubscriptionInput(
  raw: unknown
): SerializedPushSubscription | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const endpoint = validatePushEndpoint(obj.endpoint);
  if (!endpoint) return null;

  const keysRaw = obj.keys;
  if (!keysRaw || typeof keysRaw !== "object" || Array.isArray(keysRaw)) {
    return null;
  }
  const keys = keysRaw as Record<string, unknown>;
  const p256dh = typeof keys.p256dh === "string" ? keys.p256dh.trim() : "";
  const auth = typeof keys.auth === "string" ? keys.auth.trim() : "";

  if (
    p256dh.length < 16 ||
    p256dh.length > 512 ||
    !BASE64URL_RE.test(p256dh)
  ) {
    return null;
  }
  if (auth.length < 8 || auth.length > 256 || !BASE64URL_RE.test(auth)) {
    return null;
  }

  return {
    endpoint,
    keys: { p256dh, auth },
  };
}

export function normalizePushPrefs(
  raw: unknown,
  fallback: PushPrefs = DEFAULT_PUSH_PREFS
): PushPrefs {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  return {
    tasks: typeof obj.tasks === "boolean" ? obj.tasks : fallback.tasks,
    habits: typeof obj.habits === "boolean" ? obj.habits : fallback.habits,
    water: typeof obj.water === "boolean" ? obj.water : fallback.water,
  };
}

export function normalizeTimezone(raw: unknown): string {
  if (typeof raw !== "string") return "America/Sao_Paulo";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return "America/Sao_Paulo";
  try {
    Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return trimmed;
  } catch {
    return "America/Sao_Paulo";
  }
}

export function isWebPushServerConfigured(): boolean {
  const publicKey = cleanEnvValue(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const privateKey = cleanEnvValue(process.env.VAPID_PRIVATE_KEY);
  return Boolean(publicKey && privateKey);
}

export function configureWebPush(): { ok: true } | { ok: false; error: string } {
  const publicKey = cleanEnvValue(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const privateKey = cleanEnvValue(process.env.VAPID_PRIVATE_KEY);
  if (!publicKey || !privateKey) {
    const message =
      "Chaves VAPID ausentes no servidor (NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY).";
    console.error("[WebPush Config]", message);
    return { ok: false, error: message };
  }

  const rawSubject =
    cleanEnvValue(process.env.VAPID_SUBJECT) || `mailto:${LEGAL_CONTACT_EMAIL}`;
  const subject =
    rawSubject.startsWith("mailto:") || rawSubject.startsWith("https://")
      ? rawSubject
      : `mailto:${LEGAL_CONTACT_EMAIL}`;

  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    return { ok: true };
  } catch (err) {
    const message = formatServerError(
      err,
      "Falha ao inicializar credenciais VAPID no web-push."
    );
    console.error("[WebPush Config] setVapidDetails falhou:", err);
    return { ok: false, error: message };
  }
}

export type PushDeliveryResult =
  | { ok: true }
  | { ok: false; expired: boolean; statusCode?: number; error?: string };

export async function sendWebPushToSubscription(
  subscription: SerializedPushSubscription,
  payload: PushNotificationPayload
): Promise<PushDeliveryResult> {
  if (!validatePushEndpoint(subscription.endpoint)) {
    return {
      ok: false,
      expired: false,
      error: "Endpoint Web Push rejeitado pela política de segurança.",
    };
  }

  const serializedPayload = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url ?? "/",
    tag: payload.tag ?? "creative-life-reminder",
    icon: payload.icon ?? "/icons/icon-192.png",
    badge: payload.badge ?? "/logo-icon.png",
  });

  try {
    await webpush.sendNotification(subscription, serializedPayload, {
      TTL: 60 * 60,
    });
    return { ok: true };
  } catch (err) {
    const statusCode =
      err && typeof err === "object" && "statusCode" in err
        ? Number((err as { statusCode?: unknown }).statusCode)
        : undefined;
    const body =
      err && typeof err === "object" && "body" in err
        ? String((err as { body?: unknown }).body ?? "").slice(0, 240)
        : "";
    const expired = statusCode === 404 || statusCode === 410;
    const message = formatServerError(
      err,
      statusCode ? `Push HTTP ${statusCode}` : "Falha ao enviar Web Push."
    );
    console.error("[WebPush Delivery] Falha ao enviar notificação:", {
      statusCode,
      expired,
      message,
      body: body || undefined,
    });
    return {
      ok: false,
      expired,
      statusCode: Number.isFinite(statusCode) ? statusCode : undefined,
      error: message,
    };
  }
}

function sha256Digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

export function verifyCronSecret(
  request: Request
): { ok: true } | { ok: false; response: NextResponse } {
  const expectedSecret = cleanEnvValue(process.env.CRON_SECRET);
  if (!expectedSecret) {
    return {
      ok: false,
      response: jsonNoStore(
        { ok: false, error: "Agendamento de notificações não configurado." },
        503
      ),
    };
  }

  const providedToken = extractBearerToken(
    request.headers.get("authorization")
  );
  if (!providedToken) {
    return {
      ok: false,
      response: jsonNoStore({ ok: false, error: "Não autorizado." }, 401),
    };
  }

  const expectedHash = sha256Digest(expectedSecret);
  const providedHash = sha256Digest(providedToken);

  if (!timingSafeEqual(expectedHash, providedHash)) {
    return {
      ok: false,
      response: jsonNoStore({ ok: false, error: "Não autorizado." }, 401),
    };
  }

  return { ok: true };
}
