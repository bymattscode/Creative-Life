import { createClient, type SupabaseClient } from "@supabase/supabase-js";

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

function decodeBase64Url(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + "=".repeat(padLen);
    if (typeof atob === "function") {
      return atob(padded);
    }
    if (typeof Buffer !== "undefined") {
      return Buffer.from(padded, "base64").toString("utf8");
    }
    return null;
  } catch {
    return null;
  }
}

function isSafePublicSupabaseKey(rawKey: string | undefined): rawKey is string {
  if (!rawKey) return false;
  const trimmed = rawKey.trim();
  if (!trimmed) return false;

  // Fail closed if a secret Supabase key was accidentally placed in NEXT_PUBLIC_*
  if (trimmed.toLowerCase().startsWith("sb_secret_")) {
    return false;
  }

  // Fail closed if a JWT carries the privileged service_role claim
  const jwtParts = trimmed.split(".");
  if (jwtParts.length === 3) {
    const decodedPayload = decodeBase64Url(jwtParts[1]);
    if (decodedPayload) {
      try {
        const parsed: unknown = JSON.parse(decodedPayload);
        if (
          parsed &&
          typeof parsed === "object" &&
          (parsed as { role?: unknown }).role === "service_role"
        ) {
          return false;
        }
      } catch {
        // Non-JSON segment; allow opaque publishable keys
      }
    }
  }

  return true;
}

const rawSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const rawSupabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured: boolean =
  isValidSupabaseUrl(rawSupabaseUrl) &&
  isSafePublicSupabaseKey(rawSupabaseAnonKey);

export const supabase: SupabaseClient | null =
  isSupabaseConfigured && rawSupabaseUrl && rawSupabaseAnonKey
    ? createClient(rawSupabaseUrl, rawSupabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: "pkce",
        },
      })
    : null;
