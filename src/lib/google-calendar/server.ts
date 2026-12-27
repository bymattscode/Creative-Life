import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, parseDateKey, toDateKey } from "@/lib/date-utils";
import type { TaskItem } from "@/lib/storage/types";
import { formatServerError } from "@/lib/push/server";

export const GCAL_OAUTH_STATE_COOKIE = "cl_gcal_oauth_state";
export const GCAL_OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/userinfo.email",
].join(" ");

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;
export const GOOGLE_FETCH_TIMEOUT_MS = 8000;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const GOOGLE_EVENT_ID_RE = /^[A-Za-z0-9_-]{5,1024}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RRULE_DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;

export function isValidDateKey(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!DATE_KEY_RE.test(trimmed)) return false;
  try {
    return toDateKey(parseDateKey(trimmed)) === trimmed;
  } catch {
    return false;
  }
}

export function isValidGoogleEventId(raw: unknown): raw is string {
  return typeof raw === "string" && GOOGLE_EVENT_ID_RE.test(raw);
}

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface GoogleTokenRecord {
  user_id: string;
  google_email: string | null;
  access_token: string;
  refresh_token: string | null;
  token_expiry: string | null;
  sync_enabled: boolean;
  last_synced_at: string | null;
}

export function cleanEnvValue(raw: string | undefined): string {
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

export function getGoogleOAuthConfig(): GoogleOAuthConfig | null {
  const clientId = cleanEnvValue(process.env.GOOGLE_CLIENT_ID);
  const clientSecret = cleanEnvValue(process.env.GOOGLE_CLIENT_SECRET);
  const redirectUri = cleanEnvValue(process.env.GOOGLE_REDIRECT_URI);

  if (!clientId || !clientSecret || !redirectUri) {
    return null;
  }

  try {
    const parsed = new URL(redirectUri);
    const isHttps = parsed.protocol === "https:";
    const isLocalHttp =
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    if (!isHttps && !isLocalHttp) {
      return null;
    }
  } catch {
    return null;
  }

  return { clientId, clientSecret, redirectUri };
}

export function isGoogleCalendarConfigured(): boolean {
  return getGoogleOAuthConfig() !== null;
}

function getStateSigningSecret(): string | null {
  const cronSecret = cleanEnvValue(process.env.CRON_SECRET);
  if (cronSecret) return cronSecret;
  const googleSecret = cleanEnvValue(process.env.GOOGLE_CLIENT_SECRET);
  if (googleSecret) return googleSecret;
  return null;
}

function sha256Buffer(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function constantTimeStringEqual(a: string, b: string): boolean {
  return timingSafeEqual(sha256Buffer(a), sha256Buffer(b));
}

export function createSignedOAuthState(userId: string): string | null {
  const secret = getStateSigningSecret();
  if (!secret || !UUID_RE.test(userId)) {
    return null;
  }

  const payload = {
    userId,
    nonce: randomBytes(16).toString("hex"),
    exp: Date.now() + OAUTH_STATE_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");

  return `${payloadB64}.${signature}`;
}

export function verifySignedOAuthState(
  stateParam: string | null,
  cookieValue: string | null
): { ok: true; userId: string } | { ok: false; reason: string } {
  const secret = getStateSigningSecret();
  if (!secret) {
    return { ok: false, reason: "Chave de assinatura OAuth ausente." };
  }
  if (!stateParam || !cookieValue) {
    return { ok: false, reason: "Parâmetro ou cookie state ausente." };
  }
  if (!constantTimeStringEqual(stateParam, cookieValue)) {
    return { ok: false, reason: "State OAuth não coincide com o cookie." };
  }

  const parts = stateParam.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: "Formato de state OAuth inválido." };
  }

  const [payloadB64, providedSig] = parts;
  const expectedSig = createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");

  if (!constantTimeStringEqual(providedSig, expectedSig)) {
    return { ok: false, reason: "Assinatura HMAC do state inválida." };
  }

  try {
    const rawJson = Buffer.from(payloadB64, "base64url").toString("utf8");
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, reason: "Payload de state inválido." };
    }
    const record = parsed as Record<string, unknown>;
    const userId = typeof record.userId === "string" ? record.userId : "";
    const exp = typeof record.exp === "number" ? record.exp : 0;

    if (!UUID_RE.test(userId)) {
      return { ok: false, reason: "Identificador de usuário inválido no state." };
    }
    if (exp <= Date.now()) {
      return { ok: false, reason: "Sessão OAuth expirada. Tente conectar novamente." };
    }

    return { ok: true, userId };
  } catch {
    return { ok: false, reason: "Falha ao decodificar state OAuth." };
  }
}

export function buildOAuthStateCookieHeader(
  value: string,
  maxAgeSeconds: number
): string {
  const parts = [
    `${GCAL_OAUTH_STATE_COOKIE}=${value}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/api/google-calendar/callback",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (process.env.NODE_ENV === "production") {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function parseCookieValue(
  cookieHeader: string | null,
  name: string
): string | null {
  if (!cookieHeader) return null;
  const segments = cookieHeader.split(";");
  for (const segment of segments) {
    const idx = segment.indexOf("=");
    if (idx === -1) continue;
    const key = segment.slice(0, idx).trim();
    if (key === name) {
      const value = segment.slice(idx + 1).trim();
      return value || null;
    }
  }
  return null;
}

export function getSafeAppOrigin(request: Request): string {
  const config = getGoogleOAuthConfig();
  if (config) {
    try {
      return new URL(config.redirectUri).origin;
    } catch {
      // Fall through to request URL
    }
  }
  try {
    return new URL(request.url).origin;
  } catch {
    return "https://creativelife.vercel.app";
  }
}

export async function getGoogleTokenRecord(
  adminClient: SupabaseClient,
  userId: string
): Promise<GoogleTokenRecord | null> {
  const { data, error } = await adminClient
    .from("google_calendar_tokens")
    .select(
      "user_id, google_email, access_token, refresh_token, token_expiry, sync_enabled, last_synced_at"
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) {
    if (error && error.code !== "PGRST116") {
      console.error("[GoogleCalendar] Falha ao buscar token:", {
        code: error.code,
        message: error.message,
      });
    }
    return null;
  }

  return data as GoogleTokenRecord;
}

export async function getValidGoogleAccessToken(
  adminClient: SupabaseClient,
  userId: string,
  forceRefresh = false
): Promise<{ ok: true; accessToken: string; record: GoogleTokenRecord } | { ok: false; error: string; status: number }> {
  const record = await getGoogleTokenRecord(adminClient, userId);
  if (!record) {
    return {
      ok: false,
      error: "Google Agenda não está conectado nesta conta.",
      status: 404,
    };
  }

  const expiryMs = record.token_expiry ? Date.parse(record.token_expiry) : 0;
  const isNearExpiry =
    !Number.isFinite(expiryMs) ||
    expiryMs - Date.now() <= TOKEN_REFRESH_BUFFER_MS;

  if (!forceRefresh && !isNearExpiry && record.access_token) {
    return { ok: true, accessToken: record.access_token, record };
  }

  if (!record.refresh_token) {
    return {
      ok: false,
      error:
        "A autorização do Google Agenda expirou. Desconecte e conecte novamente.",
      status: 401,
    };
  }

  const oauthConfig = getGoogleOAuthConfig();
  if (!oauthConfig) {
    return {
      ok: false,
      error: "Integração com Google Agenda não configurada no servidor.",
      status: 503,
    };
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: oauthConfig.clientId,
        client_secret: oauthConfig.clientSecret,
        refresh_token: record.refresh_token,
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    });

    const tokenJson = (await tokenRes.json().catch(() => null)) as {
      access_token?: string;
      expires_in?: number;
      refresh_token?: string;
      error?: string;
    } | null;

    if (!tokenRes.ok || !tokenJson?.access_token) {
      console.error("[GoogleCalendar] Falha ao renovar access_token:", {
        status: tokenRes.status,
        googleError: tokenJson?.error ?? "UNKNOWN",
      });
      return {
        ok: false,
        error:
          "Não foi possível renovar a autorização do Google Agenda. Reconecte sua conta.",
        status: 401,
      };
    }

    const expiresInSec =
      typeof tokenJson.expires_in === "number" && tokenJson.expires_in > 0
        ? tokenJson.expires_in
        : 3600;
    const nextExpiryIso = new Date(
      Date.now() + expiresInSec * 1000
    ).toISOString();
    const nowIso = new Date().toISOString();
    const nextRefreshToken = tokenJson.refresh_token || record.refresh_token;

    const { error: updateError } = await adminClient
      .from("google_calendar_tokens")
      .update({
        access_token: tokenJson.access_token,
        refresh_token: nextRefreshToken,
        token_expiry: nextExpiryIso,
        updated_at: nowIso,
      })
      .eq("user_id", userId);

    if (updateError) {
      console.error("[GoogleCalendar] Falha ao persistir token renovado:", {
        code: updateError.code,
        message: updateError.message,
      });
    }

    return {
      ok: true,
      accessToken: tokenJson.access_token,
      record: {
        ...record,
        access_token: tokenJson.access_token,
        refresh_token: nextRefreshToken,
        token_expiry: nextExpiryIso,
      },
    };
  } catch (err) {
    console.error("[GoogleCalendar] Exceção ao renovar token:", {
      message: formatServerError(err, "Erro de rede ao renovar token."),
    });
    return {
      ok: false,
      error: "Erro de conexão ao renovar autorização do Google Agenda.",
      status: 502,
    };
  }
}

export async function googleCalendarApiRequest(
  adminClient: SupabaseClient,
  userId: string,
  path: string,
  init: RequestInit = {}
): Promise<
  | { ok: true; response: Response }
  | { ok: false; error: string; status: number }
> {
  const tokenResult = await getValidGoogleAccessToken(
    adminClient,
    userId,
    false
  );
  if (!tokenResult.ok) {
    return tokenResult;
  }

  const url = `https://www.googleapis.com/calendar/v3${path}`;
  const buildHeaders = (accessToken: string): Headers => {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${accessToken}`);
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    return headers;
  };

  try {
    let response = await fetch(url, {
      ...init,
      headers: buildHeaders(tokenResult.accessToken),
      signal: init.signal ?? AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    });

    if (response.status === 401) {
      const refreshed = await getValidGoogleAccessToken(
        adminClient,
        userId,
        true
      );
      if (!refreshed.ok) {
        return refreshed;
      }
      response = await fetch(url, {
        ...init,
        headers: buildHeaders(refreshed.accessToken),
        signal: init.signal ?? AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
      });
    }

    return { ok: true, response };
  } catch (err) {
    console.error("[GoogleCalendar] Erro de rede na Calendar API:", {
      path,
      message: formatServerError(err, "Erro de rede."),
    });
    return {
      ok: false,
      error: "Erro de conexão com o Google Agenda.",
      status: 502,
    };
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseTaskTime(rawTime: string | undefined): { hh: number; mm: number } | null {
  if (!rawTime) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(rawTime.trim());
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (
    !Number.isInteger(hh) ||
    !Number.isInteger(mm) ||
    hh < 0 ||
    hh > 23 ||
    mm < 0 ||
    mm > 59
  ) {
    return null;
  }
  return { hh, mm };
}

function buildRecurrenceRules(task: TaskItem): string[] | undefined {
  const rec = task.recurrence;
  if (!rec || rec.type === "none") return undefined;

  switch (rec.type) {
    case "daily":
      return ["RRULE:FREQ=DAILY"];
    case "weekdays":
      return ["RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"];
    case "weekly": {
      const validDays = Array.isArray(rec.daysOfWeek)
        ? rec.daysOfWeek
            .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
            .map((d) => RRULE_DAYS[d])
        : [];
      const byDay =
        validDays.length > 0
          ? Array.from(new Set(validDays))
          : [RRULE_DAYS[parseDateKey(task.dateKey).getDay()]];
      return [`RRULE:FREQ=WEEKLY;BYDAY=${byDay.join(",")}`];
    }
    case "monthly":
      return ["RRULE:FREQ=MONTHLY"];
    default:
      return undefined;
  }
}

function buildEventDescription(task: TaskItem): string {
  const sections: string[] = [];
  if (typeof task.description === "string" && task.description.trim()) {
    sections.push(task.description.trim());
  }
  if (Array.isArray(task.checklist) && task.checklist.length > 0) {
    const lines = task.checklist
      .slice(0, 12)
      .map((item) => `${item.done ? "[x]" : "[ ]"} ${item.text}`);
    sections.push(`Checklist:\n${lines.join("\n")}`);
  }
  sections.push("Sincronizado pelo Creative Life.");
  return sections.join("\n\n").slice(0, 4000);
}

export function buildGoogleCalendarEventPayload(
  task: TaskItem,
  timeZone: string,
  mode: "create" | "patch" = "create"
): Record<string, unknown> {
  const isRecurring = Boolean(task.recurrence && task.recurrence.type !== "none");
  const isCompletedSynced = !isRecurring && task.completed;
  const rawTitle = typeof task.title === "string" ? task.title.trim() : "";
  const cleanTitle = rawTitle || "Tarefa Creative Life";
  const summary = isCompletedSynced ? `✓ ${cleanTitle}` : cleanTitle;
  const transparency = isCompletedSynced ? "transparent" : "opaque";

  const parsedTime = parseTaskTime(task.time);
  const startEnd = parsedTime
    ? (() => {
        const startTotal = parsedTime.hh * 60 + parsedTime.mm;
        const rawEndTotal = startTotal + 60;
        const endDateKey =
          rawEndTotal >= 1440 ? addDays(task.dateKey, 1) : task.dateKey;
        const endTotal = rawEndTotal % 1440;
        const endHh = Math.floor(endTotal / 60);
        const endMm = endTotal % 60;
        const startDateTime = `${task.dateKey}T${pad2(parsedTime.hh)}:${pad2(parsedTime.mm)}:00`;
        const endDateTime = `${endDateKey}T${pad2(endHh)}:${pad2(endMm)}:00`;

        if (mode === "patch") {
          return {
            start: { dateTime: startDateTime, timeZone, date: null },
            end: { dateTime: endDateTime, timeZone, date: null },
          };
        }
        return {
          start: { dateTime: startDateTime, timeZone },
          end: { dateTime: endDateTime, timeZone },
        };
      })()
    : mode === "patch"
      ? {
          start: { date: task.dateKey, dateTime: null, timeZone: null },
          end: {
            date: addDays(task.dateKey, 1),
            dateTime: null,
            timeZone: null,
          },
        }
      : {
          start: { date: task.dateKey },
          end: { date: addDays(task.dateKey, 1) },
        };

  const recurrence = buildRecurrenceRules(task);

  return {
    summary,
    description: buildEventDescription(task),
    ...startEnd,
    transparency,
    ...(mode === "patch"
      ? { recurrence: recurrence ?? [] }
      : recurrence
        ? { recurrence }
        : {}),
    extendedProperties: {
      private: {
        source: "creative-life",
        creativeLifeTaskId: task.id,
      },
    },
  };
}
