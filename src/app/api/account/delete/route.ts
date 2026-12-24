import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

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

function jsonNoStore(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function DELETE(request: Request) {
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

    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (serviceRoleKey) {
      const adminClient = createClient(supabaseUrl, serviceRoleKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });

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
