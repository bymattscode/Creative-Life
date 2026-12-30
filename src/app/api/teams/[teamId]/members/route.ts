import { randomBytes } from "node:crypto";
import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import {
  canAssignRole,
  canInviteTeamMembers,
  canManageMember,
  isValidTeamRole,
  type TeamRole,
} from "@/lib/collaboration/roles";
import type { TeamMemberItem } from "@/lib/collaboration/types";
import {
  getRequestOrigin,
  isMissingTableError,
  isValidUuid,
  normalizeEmail,
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
} from "@/lib/collaboration/server";
import {
  MIGRATION_0007_REQUIRED_ERROR,
  normalizeShareStatus,
  normalizeTeamRole,
  normalizeTeamStatus,
  resolveTeamAccess,
  type RawTeamMemberRow,
} from "@/lib/collaboration/team-server";

export async function POST(
  request: Request,
  context: { params: Promise<{ teamId: string }> }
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
      `teams:members:invite:${auth.user.id}`,
      30,
      15 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Muitos convites criados em sequência. Aguarde alguns minutos.",
        },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    const { teamId } = await context.params;
    if (!isValidUuid(teamId)) {
      return jsonNoStore(
        { ok: false, error: "Identificador de quadro inválido." },
        400
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonNoStore({ ok: false, error: "Corpo JSON inválido." }, 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonNoStore(
        { ok: false, error: "Parâmetros de convite inválidos." },
        400
      );
    }

    const payload = body as Record<string, unknown>;
    const mode =
      payload.mode === "email"
        ? "email"
        : payload.mode === "link"
          ? "link"
          : null;
    if (!mode) {
      return jsonNoStore(
        { ok: false, error: "Modo de convite inválido." },
        400
      );
    }

    const rawRole = payload.role;
    if (!isValidTeamRole(rawRole) || rawRole === "owner") {
      return jsonNoStore(
        { ok: false, error: "Cargo inválido para convite." },
        400
      );
    }
    const targetRole: TeamRole = rawRole;

    const requestedModules = sanitizeAllowedModules(payload.allowedModules);
    if (requestedModules.length === 0) {
      return jsonNoStore(
        { ok: false, error: "Selecione pelo menos uma área para o membro." },
        400
      );
    }

    let normalizedInvitedEmail: string | null = null;
    if (mode === "email") {
      normalizedInvitedEmail = normalizeEmail(
        payload.invitedEmail ?? payload.memberEmail ?? payload.email
      );
      if (!normalizedInvitedEmail) {
        return jsonNoStore(
          { ok: false, error: "Informe um endereço de e-mail válido." },
          400
        );
      }
      if (
        auth.user.email &&
        auth.user.email.trim().toLowerCase() === normalizedInvitedEmail
      ) {
        return jsonNoStore(
          {
            ok: false,
            error: "Você não pode convidar o seu próprio e-mail.",
          },
          400
        );
      }
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return jsonNoStore(
        { ok: false, error: "Serviço administrativo indisponível." },
        503
      );
    }

    const { access, errorCode } = await resolveTeamAccess(
      admin,
      teamId,
      auth.user.id
    );

    if (isMissingTableError(errorCode)) {
      return jsonNoStore(
        { ok: false, error: MIGRATION_0007_REQUIRED_ERROR },
        503
      );
    }

    if (errorCode) {
      return jsonNoStore(
        { ok: false, error: "Não foi possível validar acesso ao quadro." },
        500
      );
    }

    if (!access) {
      return jsonNoStore({ ok: false, error: "Quadro não encontrado." }, 404);
    }

    if (normalizeTeamStatus(access.team.status) === "archived") {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Reative o quadro antes de convidar novos participantes.",
        },
        409
      );
    }

    if (!canInviteTeamMembers(access.role)) {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Apenas proprietários e administradores podem convidar membros.",
        },
        403
      );
    }

    if (!canAssignRole(access.role, targetRole)) {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Seu cargo não permite atribuir esse nível de permissão.",
        },
        403
      );
    }

    const teamAllowedSet = new Set(access.teamAllowedModules);
    const actorAllowedSet = new Set(access.myAllowedModules);
    const validModules = requestedModules.filter((mod) => {
      if (!teamAllowedSet.has(mod)) return false;
      if (access.role === "admin" && !actorAllowedSet.has(mod)) return false;
      return true;
    });

    if (
      validModules.length === 0 ||
      validModules.length !== requestedModules.length
    ) {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Selecione apenas áreas liberadas neste quadro para o convite.",
        },
        400
      );
    }

    const nowIso = new Date().toISOString();
    const origin = getRequestOrigin(request);

    if (mode === "email" && normalizedInvitedEmail) {
      // Exact equality match (never .ilike)
      const { data: existingRows, error: findErr } = await admin
        .from("team_members")
        .select(
          "id, team_id, user_id, invited_email, invite_token, role, allowed_modules, status, created_at, updated_at"
        )
        .eq("team_id", teamId)
        .in("status", ["pending", "accepted"])
        .eq("invited_email", normalizedInvitedEmail)
        .limit(1);

      if (!findErr && Array.isArray(existingRows) && existingRows.length > 0) {
        const existing = existingRows[0] as RawTeamMemberRow;
        const existingRole =
          existing.user_id === access.team.owner_id
            ? "owner"
            : normalizeTeamRole(existing.role);

        if (existing.user_id === access.team.owner_id) {
          return jsonNoStore(
            {
              ok: false,
              error: "Este e-mail já pertence ao proprietário do quadro.",
            },
            400
          );
        }

        if (!canManageMember(access.role, existingRole)) {
          return jsonNoStore(
            {
              ok: false,
              error:
                "Você não tem permissão para alterar o cargo deste participante ou convite.",
            },
            403
          );
        }

        if (access.role === "admin") {
          const existingModules = sanitizeAllowedModules(
            existing.allowed_modules
          );
          if (existingModules.some((mod) => !actorAllowedSet.has(mod))) {
            return jsonNoStore(
              {
                ok: false,
                error:
                  "Este convite inclui áreas fora do seu escopo de administração.",
              },
              403
            );
          }
        }

        const { data: updated, error: updateErr } = await admin
          .from("team_members")
          .update({
            role: targetRole,
            allowed_modules: validModules,
            updated_at: nowIso,
          })
          .eq("id", existing.id)
          .eq("team_id", teamId)
          .select(
            "id, team_id, user_id, invited_email, invite_token, role, allowed_modules, status, created_at, updated_at"
          )
          .single();

        if (updateErr || !updated) {
          console.error(
            "[Teams Members POST] Falha ao atualizar convite existente:",
            { code: updateErr?.code }
          );
          return jsonNoStore(
            { ok: false, error: "Não foi possível atualizar o convite." },
            500
          );
        }

        const updatedRow = updated as RawTeamMemberRow;
        const profileMap = updatedRow.user_id
          ? await resolveUserDisplayProfiles(admin, [updatedRow.user_id])
          : new Map();
        const info = updatedRow.user_id
          ? profileMap.get(updatedRow.user_id)
          : null;

        const member: TeamMemberItem = {
          id: updatedRow.id,
          teamId: updatedRow.team_id,
          userId: updatedRow.user_id,
          name: info?.name ?? null,
          email: updatedRow.invited_email ?? info?.email ?? null,
          avatarUrl: info?.avatarUrl ?? null,
          inviteToken: updatedRow.invite_token,
          role: normalizeTeamRole(updatedRow.role),
          allowedModules: sanitizeAllowedModules(updatedRow.allowed_modules),
          status: normalizeShareStatus(updatedRow.status),
          createdAt: updatedRow.created_at,
          updatedAt: updatedRow.updated_at,
        };

        return jsonNoStore(
          {
            ok: true,
            updatedExisting: true,
            member,
            inviteUrl: `${origin}/convite/${member.inviteToken}`,
          },
          200
        );
      }
    }

    const inviteToken = randomBytes(24).toString("base64url");
    const { data: inserted, error: insertErr } = await admin
      .from("team_members")
      .insert({
        team_id: teamId,
        user_id: null,
        invited_email: normalizedInvitedEmail,
        invite_token: inviteToken,
        role: targetRole,
        allowed_modules: validModules,
        status: "pending",
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select(
        "id, team_id, user_id, invited_email, invite_token, role, allowed_modules, status, created_at, updated_at"
      )
      .single();

    if (insertErr || !inserted) {
      console.error("[Teams Members POST] Falha ao criar convite:", {
        code: insertErr?.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível criar o convite agora." },
        500
      );
    }

    const insertedRow = inserted as RawTeamMemberRow;
    const member: TeamMemberItem = {
      id: insertedRow.id,
      teamId: insertedRow.team_id,
      userId: null,
      name: null,
      email: insertedRow.invited_email,
      avatarUrl: null,
      inviteToken: insertedRow.invite_token,
      role: normalizeTeamRole(insertedRow.role),
      allowedModules: sanitizeAllowedModules(insertedRow.allowed_modules),
      status: "pending",
      createdAt: insertedRow.created_at,
      updatedAt: insertedRow.updated_at,
    };

    return jsonNoStore(
      {
        ok: true,
        member,
        inviteUrl: `${origin}/convite/${member.inviteToken}`,
      },
      201
    );
  } catch (err) {
    console.error("[Teams Members POST] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao criar convite."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao criar convite." },
      500
    );
  }
}
