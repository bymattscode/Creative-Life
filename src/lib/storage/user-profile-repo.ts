import { supabase } from "@/lib/supabase";

export interface UserProfileRow {
  user_id: string;
  email: string | null;
  full_name: string | null;
  whatsapp: string | null;
  utm_source: string | null;
  avatar_url?: string | null;
}

export interface UpsertUserProfilePayload {
  user_id: string;
  email?: string | null;
  full_name?: string | null;
  whatsapp?: string | null;
  utm_source?: string | null;
  avatarUrl?: string | null;
  avatar_url?: string | null;
}

export interface FetchUserProfileResult {
  profile: UserProfileRow | null;
  error: string | null;
  tableMissing: boolean;
}

const IPV4_LITERAL_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function isMissingTableCode(code: string | undefined): boolean {
  return code === "PGRST205" || code === "42P01";
}

function isMissingColumnCode(code: string | undefined): boolean {
  return code === "42703" || code === "PGRST204";
}

function sanitizeAvatarUrlForProfile(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    const hostname = parsed.hostname.toLowerCase();
    if (
      !hostname ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "[::1]" ||
      hostname.startsWith("[") ||
      hostname.includes(":") ||
      IPV4_LITERAL_RE.test(hostname) ||
      !hostname.includes(".")
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function fetchUserProfile(
  userId: string
): Promise<FetchUserProfileResult> {
  if (!supabase || !userId) {
    return { profile: null, error: null, tableMissing: false };
  }

  try {
    const primary = await supabase
      .from("user_profiles")
      .select("user_id, email, full_name, whatsapp, utm_source, avatar_url")
      .eq("user_id", userId)
      .maybeSingle();

    let data: Record<string, unknown> | null =
      (primary.data as Record<string, unknown> | null) ?? null;
    let error = primary.error;

    if (isMissingColumnCode(error?.code)) {
      const fallback = await supabase
        .from("user_profiles")
        .select("user_id, email, full_name, whatsapp, utm_source")
        .eq("user_id", userId)
        .maybeSingle();
      data = (fallback.data as Record<string, unknown> | null) ?? null;
      error = fallback.error;
    }

    if (error) {
      if (isMissingTableCode(error.code)) {
        return { profile: null, error: null, tableMissing: true };
      }
      if (error.code === "PGRST116") {
        return { profile: null, error: null, tableMissing: false };
      }
      return {
        profile: null,
        error: "Não foi possível consultar seu perfil agora.",
        tableMissing: false,
      };
    }

    if (!data) {
      return { profile: null, error: null, tableMissing: false };
    }

    return {
      profile: {
        user_id: String(data.user_id),
        email: typeof data.email === "string" ? data.email : null,
        full_name: typeof data.full_name === "string" ? data.full_name : null,
        whatsapp: typeof data.whatsapp === "string" ? data.whatsapp : null,
        utm_source:
          typeof data.utm_source === "string" ? data.utm_source : null,
        avatar_url: sanitizeAvatarUrlForProfile(data.avatar_url),
      },
      error: null,
      tableMissing: false,
    };
  } catch {
    return {
      profile: null,
      error: "Erro de conexão ao consultar seu perfil.",
      tableMissing: false,
    };
  }
}

export async function upsertUserProfile(
  payload: UpsertUserProfilePayload
): Promise<{ profile: UserProfileRow | null; error: string | null }> {
  if (!supabase || !payload.user_id) {
    return {
      profile: null,
      error: "Autenticação em nuvem não configurada neste ambiente.",
    };
  }

  try {
    const baseRecord: Record<string, unknown> = {
      user_id: payload.user_id,
      updated_at: new Date().toISOString(),
    };

    if (payload.email !== undefined) baseRecord.email = payload.email;
    if (payload.full_name !== undefined) {
      baseRecord.full_name = payload.full_name;
    }
    if (payload.whatsapp !== undefined) baseRecord.whatsapp = payload.whatsapp;
    if (
      typeof payload.utm_source === "string" &&
      payload.utm_source.trim().length > 0
    ) {
      baseRecord.utm_source = payload.utm_source.trim().slice(0, 120);
    }

    const rawAvatarInput =
      payload.avatarUrl !== undefined ? payload.avatarUrl : payload.avatar_url;
    const hasAvatarField = rawAvatarInput !== undefined;
    const sanitizedAvatar = hasAvatarField
      ? sanitizeAvatarUrlForProfile(rawAvatarInput)
      : undefined;

    const recordWithAvatar: Record<string, unknown> = hasAvatarField
      ? { ...baseRecord, avatar_url: sanitizedAvatar }
      : baseRecord;

    const primary = await supabase
      .from("user_profiles")
      .upsert(recordWithAvatar, { onConflict: "user_id" })
      .select("user_id, email, full_name, whatsapp, utm_source, avatar_url")
      .single();

    let data: Record<string, unknown> | null =
      (primary.data as Record<string, unknown> | null) ?? null;
    let error = primary.error;

    // Graceful retry if avatar_url column (migration 0007) has not been applied yet
    if (isMissingColumnCode(error?.code)) {
      const fallback = await supabase
        .from("user_profiles")
        .upsert(baseRecord, { onConflict: "user_id" })
        .select("user_id, email, full_name, whatsapp, utm_source")
        .single();
      data = (fallback.data as Record<string, unknown> | null) ?? null;
      error = fallback.error;
    }

    if (error || !data) {
      if (isMissingTableCode(error?.code)) {
        return {
          profile: null,
          error:
            "Tabela de perfil ainda não disponível neste ambiente. Tente novamente em instantes.",
        };
      }
      return {
        profile: null,
        error: "Não foi possível salvar seu WhatsApp agora. Tente novamente.",
      };
    }

    return {
      profile: {
        user_id: String(data.user_id),
        email: typeof data.email === "string" ? data.email : null,
        full_name: typeof data.full_name === "string" ? data.full_name : null,
        whatsapp: typeof data.whatsapp === "string" ? data.whatsapp : null,
        utm_source:
          typeof data.utm_source === "string" ? data.utm_source : null,
        avatar_url: sanitizeAvatarUrlForProfile(data.avatar_url),
      },
      error: null,
    };
  } catch {
    return {
      profile: null,
      error: "Erro de conexão ao salvar seu WhatsApp.",
    };
  }
}
