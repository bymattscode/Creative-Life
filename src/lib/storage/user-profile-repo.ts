import { supabase } from "@/lib/supabase";

export interface UserProfileRow {
  user_id: string;
  email: string | null;
  full_name: string | null;
  whatsapp: string | null;
  utm_source: string | null;
}

export interface UpsertUserProfilePayload {
  user_id: string;
  email?: string | null;
  full_name?: string | null;
  whatsapp?: string | null;
  utm_source?: string | null;
}

export interface FetchUserProfileResult {
  profile: UserProfileRow | null;
  error: string | null;
  tableMissing: boolean;
}

function isMissingTableCode(code: string | undefined): boolean {
  return code === "PGRST205" || code === "42P01";
}

export async function fetchUserProfile(
  userId: string
): Promise<FetchUserProfileResult> {
  if (!supabase || !userId) {
    return { profile: null, error: null, tableMissing: false };
  }

  try {
    const { data, error } = await supabase
      .from("user_profiles")
      .select("user_id, email, full_name, whatsapp, utm_source")
      .eq("user_id", userId)
      .maybeSingle();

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
    const record: Record<string, unknown> = {
      user_id: payload.user_id,
      updated_at: new Date().toISOString(),
    };

    if (payload.email !== undefined) record.email = payload.email;
    if (payload.full_name !== undefined) record.full_name = payload.full_name;
    if (payload.whatsapp !== undefined) record.whatsapp = payload.whatsapp;
    if (
      typeof payload.utm_source === "string" &&
      payload.utm_source.trim().length > 0
    ) {
      record.utm_source = payload.utm_source.trim().slice(0, 120);
    }

    const { data, error } = await supabase
      .from("user_profiles")
      .upsert(record, { onConflict: "user_id" })
      .select("user_id, email, full_name, whatsapp, utm_source")
      .single();

    if (error) {
      if (isMissingTableCode(error.code)) {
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
