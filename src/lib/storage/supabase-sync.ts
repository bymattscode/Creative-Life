import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { isValidAppState, migrateState } from "./local-storage-repo";
import type { AppState } from "./types";

export interface CloudWorkspaceResult {
  state: AppState | null;
  updatedAt: string | null;
  error: string | null;
  errorCode?: string | null;
}

export interface UpsertCloudWorkspaceResult {
  updatedAt: string | null;
  error: string | null;
  errorCode?: string | null;
}

const WORKSPACE_TABLE = "user_workspace";

function normalizeCloudPayload(raw: unknown): AppState | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  if (isValidAppState(raw)) {
    return migrateState(raw);
  }
  const partial = raw as Partial<AppState>;
  const hasRecognizableShape =
    (partial.profile && typeof partial.profile === "object") ||
    Array.isArray(partial.tasks) ||
    Array.isArray(partial.habits);

  if (!hasRecognizableShape) {
    return null;
  }
  return migrateState(partial);
}

export async function fetchCloudWorkspace(
  userId: string
): Promise<CloudWorkspaceResult> {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return {
      state: null,
      updatedAt: null,
      error: "Serviço de nuvem indisponível.",
    };
  }

  try {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      console.error("[CreativeLife Sync] fetchCloudWorkspace sem sessão ativa:", {
        code: sessionError?.code ?? "NO_SESSION",
        message: sessionError?.message ?? "Access token ausente no cliente Supabase.",
      });
      return {
        state: null,
        updatedAt: null,
        error: "Sessão indisponível para sincronizar.",
        errorCode: sessionError?.code ?? "NO_SESSION",
      };
    }

    const { data, error } = await supabase
      .from(WORKSPACE_TABLE)
      .select("state, updated_at")
      .eq("user_id", userId)
      .maybeSingle();

    // New user with no row yet is NOT an error or offline state
    if (error && error.code === "PGRST116") {
      return {
        state: null,
        updatedAt: null,
        error: null,
      };
    }

    if (error) {
      console.error("[CreativeLife Sync] Erro no select em public.user_workspace:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      });
      return {
        state: null,
        updatedAt: null,
        error: "Não foi possível carregar os dados da nuvem.",
        errorCode: error.code,
      };
    }

    if (!data || data.state == null) {
      return {
        state: null,
        updatedAt: null,
        error: null,
      };
    }

    const normalized = normalizeCloudPayload(data.state);
    if (!normalized) {
      console.error("[CreativeLife Sync] Payload inválido em public.user_workspace:", {
        code: "INVALID_PAYLOAD",
        message: "O JSON salvo em user_workspace.state não corresponde ao AppState esperado.",
      });
      return {
        state: null,
        updatedAt: null,
        error: "Formato de dados na nuvem inválido.",
        errorCode: "INVALID_PAYLOAD",
      };
    }

    return {
      state: normalized,
      updatedAt: typeof data.updated_at === "string" ? data.updated_at : null,
      error: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[CreativeLife Sync] Exceção ao buscar public.user_workspace:", {
      code: "NETWORK_EXCEPTION",
      message,
    });
    return {
      state: null,
      updatedAt: null,
      error: "Erro de conexão ao buscar dados na nuvem.",
      errorCode: "NETWORK_EXCEPTION",
    };
  }
}

export async function upsertCloudWorkspace(
  userId: string,
  state: AppState
): Promise<UpsertCloudWorkspaceResult> {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return {
      updatedAt: null,
      error: "Serviço de nuvem indisponível.",
    };
  }

  const clientTimestamp = new Date().toISOString();

  try {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      console.error("[CreativeLife Sync] upsertCloudWorkspace sem sessão ativa:", {
        code: sessionError?.code ?? "NO_SESSION",
        message: sessionError?.message ?? "Access token ausente no cliente Supabase.",
      });
      return {
        updatedAt: null,
        error: "Sessão indisponível para salvar na nuvem.",
        errorCode: sessionError?.code ?? "NO_SESSION",
      };
    }

    const { data, error } = await supabase
      .from(WORKSPACE_TABLE)
      .upsert(
        {
          user_id: userId,
          state,
          updated_at: clientTimestamp,
        },
        { onConflict: "user_id" }
      )
      .select("updated_at")
      .maybeSingle();

    if (error && error.code !== "PGRST116") {
      console.error("[CreativeLife Sync] Erro no upsert em public.user_workspace:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      });
      return {
        updatedAt: null,
        error: "Não foi possível sincronizar os dados na nuvem.",
        errorCode: error.code,
      };
    }

    return {
      updatedAt:
        typeof data?.updated_at === "string"
          ? data.updated_at
          : clientTimestamp,
      error: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[CreativeLife Sync] Exceção ao salvar em public.user_workspace:", {
      code: "NETWORK_EXCEPTION",
      message,
    });
    return {
      updatedAt: null,
      error: "Erro de conexão ao salvar dados na nuvem.",
      errorCode: "NETWORK_EXCEPTION",
    };
  }
}
