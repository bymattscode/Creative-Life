import { createEmptyState } from "@/lib/storage/demo-data";
import { migrateState } from "@/lib/storage/local-storage-repo";
import type { AppState } from "@/lib/storage/types";
import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import { isValidShareRole, type ShareRole } from "@/lib/collaboration/types";
import {
  isValidUuid,
  mergeAllowedWorkspaceState,
  pickAllowedWorkspaceState,
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
} from "@/lib/collaboration/server";

const MAX_SHARED_PAYLOAD_BYTES = 5 * 1024 * 1024;
const MAX_TASKS_COUNT = 5000;
const MAX_COLLECTION_COUNT = 1000;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function exceedsCollectionLimits(rawState: Record<string, unknown>): boolean {
  if (Array.isArray(rawState.tasks) && rawState.tasks.length > MAX_TASKS_COUNT) {
    return true;
  }
  const boundedKeys = [
    "taskCategories",
    "routineBlocks",
    "habits",
    "goalCategories",
    "goals",
    "books",
    "quotes",
    "notes",
    "contentItems",
  ] as const;

  for (const key of boundedKeys) {
    const val = rawState[key];
    if (Array.isArray(val) && val.length > MAX_COLLECTION_COUNT) {
      return true;
    }
  }
  return false;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ ownerId: string }> }
) {
  try {
    const auth = await verifySupabaseBearerUser(request);
    if (!auth.ok) return auth.response;

    const rateLimit = consumePushRateLimit(
      `workspace:shared:get:${auth.user.id}`,
      120,
      5 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        { ok: false, error: "Muitas requisições em sequência. Aguarde." },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    const { ownerId } = await context.params;
    if (!isValidUuid(ownerId)) {
      return jsonNoStore(
        { ok: false, error: "Identificador de espaço inválido." },
        400
      );
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return jsonNoStore(
        { ok: false, error: "Serviço administrativo indisponível." },
        503
      );
    }

    const { data: share, error: shareError } = await admin
      .from("workspace_shares")
      .select("id, owner_id, role, allowed_modules, status")
      .eq("owner_id", ownerId)
      .eq("member_id", auth.user.id)
      .eq("status", "accepted")
      .maybeSingle();

    if (shareError) {
      console.error("[Shared Workspace GET] Falha ao verificar permissão:", {
        code: shareError.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível validar acesso ao espaço." },
        500
      );
    }

    if (!share) {
      return jsonNoStore(
        {
          ok: false,
          error: "Você não tem acesso a este espaço compartilhado.",
        },
        403
      );
    }

    const allowedModules = sanitizeAllowedModules(share.allowed_modules);
    if (allowedModules.length === 0) {
      return jsonNoStore(
        { ok: false, error: "Nenhuma área liberada para este acesso." },
        403
      );
    }

    const role: ShareRole = isValidShareRole(share.role) ? share.role : "viewer";

    const [{ data: workspaceRow, error: wsError }, profileMap] =
      await Promise.all([
        admin
          .from("user_workspace")
          .select("state, updated_at")
          .eq("user_id", ownerId)
          .maybeSingle(),
        resolveUserDisplayProfiles(admin, [ownerId]),
      ]);

    if (wsError && wsError.code !== "PGRST116") {
      console.error("[Shared Workspace GET] Falha ao carregar workspace:", {
        code: wsError.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível carregar o espaço compartilhado." },
        500
      );
    }

    const ownerName = profileMap.get(ownerId)?.name ?? "Espaço compartilhado";
    const fullState: AppState =
      workspaceRow?.state &&
      typeof workspaceRow.state === "object" &&
      !Array.isArray(workspaceRow.state)
        ? migrateState(workspaceRow.state as Partial<AppState>)
        : createEmptyState();

    const slicedState = pickAllowedWorkspaceState(
      fullState,
      allowedModules,
      ownerName
    );

    return jsonNoStore(
      {
        ok: true,
        state: slicedState,
        share: {
          id: share.id,
          ownerId,
          ownerName,
          role,
          allowedModules,
        },
        updatedAt:
          typeof workspaceRow?.updated_at === "string"
            ? workspaceRow.updated_at
            : null,
      },
      200
    );
  } catch (err) {
    console.error("[Shared Workspace GET] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao carregar espaço compartilhado."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao carregar espaço compartilhado." },
      500
    );
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ ownerId: string }> }
) {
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
      `workspace:shared:put:${auth.user.id}`,
      120,
      5 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        { ok: false, error: "Muitas atualizações em sequência. Aguarde." },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    const { ownerId } = await context.params;
    if (!isValidUuid(ownerId)) {
      return jsonNoStore(
        { ok: false, error: "Identificador de espaço inválido." },
        400
      );
    }

    let rawText: string;
    try {
      rawText = await request.text();
    } catch {
      return jsonNoStore({ ok: false, error: "Corpo JSON inválido." }, 400);
    }

    if (Buffer.byteLength(rawText, "utf8") > MAX_SHARED_PAYLOAD_BYTES) {
      return jsonNoStore(
        { ok: false, error: "Payload excede o limite máximo permitido." },
        413
      );
    }

    let body: unknown;
    try {
      body = JSON.parse(rawText, (key, value) =>
        FORBIDDEN_KEYS.has(key) ? undefined : value
      );
    } catch {
      return jsonNoStore({ ok: false, error: "Corpo JSON inválido." }, 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonNoStore({ ok: false, error: "Payload inválido." }, 400);
    }

    const rawIncomingState = (body as Record<string, unknown>).state;
    if (
      !rawIncomingState ||
      typeof rawIncomingState !== "object" ||
      Array.isArray(rawIncomingState)
    ) {
      return jsonNoStore(
        { ok: false, error: "Estado do workspace ausente ou inválido." },
        400
      );
    }

    if (exceedsCollectionLimits(rawIncomingState as Record<string, unknown>)) {
      return jsonNoStore(
        {
          ok: false,
          error: "Limite máximo de itens excedido neste espaço.",
        },
        413
      );
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return jsonNoStore(
        { ok: false, error: "Serviço administrativo indisponível." },
        503
      );
    }

    const { data: share, error: shareError } = await admin
      .from("workspace_shares")
      .select("id, owner_id, role, allowed_modules, status")
      .eq("owner_id", ownerId)
      .eq("member_id", auth.user.id)
      .eq("status", "accepted")
      .maybeSingle();

    if (shareError) {
      console.error("[Shared Workspace PUT] Falha ao verificar permissão:", {
        code: shareError.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível validar permissão de edição." },
        500
      );
    }

    if (!share) {
      return jsonNoStore(
        { ok: false, error: "Você não tem acesso a este espaço." },
        403
      );
    }

    if (share.role !== "editor") {
      return jsonNoStore(
        {
          ok: false,
          error: "Você possui apenas permissão de leitura neste espaço.",
        },
        403
      );
    }

    const allowedModules = sanitizeAllowedModules(share.allowed_modules);
    if (allowedModules.length === 0) {
      return jsonNoStore(
        { ok: false, error: "Nenhuma área liberada para edição." },
        403
      );
    }

    const { data: currentRow, error: readErr } = await admin
      .from("user_workspace")
      .select("state")
      .eq("user_id", ownerId)
      .maybeSingle();

    if (readErr && readErr.code !== "PGRST116") {
      console.error("[Shared Workspace PUT] Falha ao ler workspace do dono:", {
        code: readErr.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível carregar dados atuais do espaço." },
        500
      );
    }

    const currentOwnerState: AppState =
      currentRow?.state &&
      typeof currentRow.state === "object" &&
      !Array.isArray(currentRow.state)
        ? migrateState(currentRow.state as Partial<AppState>)
        : createEmptyState();

    const mergedState = mergeAllowedWorkspaceState(
      currentOwnerState,
      rawIncomingState as Partial<AppState>,
      allowedModules
    );

    const updatedAt = new Date().toISOString();
    const { data: savedRow, error: saveError } = await admin
      .from("user_workspace")
      .upsert(
        {
          user_id: ownerId,
          state: mergedState,
          updated_at: updatedAt,
        },
        { onConflict: "user_id" }
      )
      .select("updated_at")
      .single();

    if (saveError) {
      console.error("[Shared Workspace PUT] Falha ao salvar alterações:", {
        code: saveError.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível salvar as alterações agora." },
        500
      );
    }

    return jsonNoStore(
      {
        ok: true,
        updatedAt:
          typeof savedRow?.updated_at === "string"
            ? savedRow.updated_at
            : updatedAt,
      },
      200
    );
  } catch (err) {
    console.error("[Shared Workspace PUT] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao salvar espaço compartilhado."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao salvar no espaço compartilhado." },
      500
    );
  }
}
