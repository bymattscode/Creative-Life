import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { isValidAppState, migrateState } from "./local-storage-repo";
import type { AppState } from "./types";

export interface CloudWorkspaceResult {
  state: AppState | null;
  updatedAt: string | null;
  error: string | null;
}

export interface UpsertCloudWorkspaceResult {
  updatedAt: string | null;
  error: string | null;
}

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
    const { data, error } = await supabase
      .from("user_workspace")
      .select("state, updated_at")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      return {
        state: null,
        updatedAt: null,
        error: "Não foi possível carregar os dados da nuvem.",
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
      return {
        state: null,
        updatedAt: null,
        error: "Formato de dados na nuvem inválido.",
      };
    }

    return {
      state: normalized,
      updatedAt: typeof data.updated_at === "string" ? data.updated_at : null,
      error: null,
    };
  } catch {
    return {
      state: null,
      updatedAt: null,
      error: "Erro de conexão ao buscar dados na nuvem.",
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
    const { data, error } = await supabase
      .from("user_workspace")
      .upsert(
        {
          user_id: userId,
          state,
          updated_at: clientTimestamp,
        },
        { onConflict: "user_id" }
      )
      .select("updated_at")
      .single();

    if (error) {
      return {
        updatedAt: null,
        error: "Não foi possível sincronizar os dados na nuvem.",
      };
    }

    return {
      updatedAt:
        typeof data?.updated_at === "string"
          ? data.updated_at
          : clientTimestamp,
      error: null,
    };
  } catch {
    return {
      updatedAt: null,
      error: "Erro de conexão ao salvar dados na nuvem.",
    };
  }
}
