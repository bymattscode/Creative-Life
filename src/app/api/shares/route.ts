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
  isValidShareRole,
  type PendingInviteForMe,
  type SharedWorkspaceSummary,
  type ShareRole,
  type ShareStatus,
  type WorkspaceParticipant,
  type WorkspaceShareItem,
} from "@/lib/collaboration/types";
import {
  computeParticipantInitials,
  computeRealtimeRoomTopic,
  maskEmail,
  normalizeEmail,
  resolveUserDisplayProfiles,
  sanitizeAllowedModules,
} from "@/lib/collaboration/server";

interface RawShareRow {
  id: string;
  owner_id: string;
  member_id: string | null;
  member_email: string | null;
  invite_token: string;
  role: string;
  allowed_modules: string[] | null;
  status: string;
  created_at: string;
  updated_at: string;
}

function getRequestOrigin(request: Request): string {
  try {
    if (process.env.VERCEL === "1") {
      const proto =
        request.headers
          .get("x-forwarded-proto")
          ?.split(",")[0]
          ?.trim()
          .toLowerCase() || "https";
      const host =
        request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
        request.headers.get("host")?.split(",")[0]?.trim();
      if (host && (proto === "https" || proto === "http")) {
        return new URL(`${proto}://${host}`).origin;
      }
    }
    return new URL(request.url).origin;
  } catch {
    return "https://creativelife.vercel.app";
  }
}

function isMissingTableError(code: string | undefined): boolean {
  return code === "PGRST205" || code === "42P01";
}

export async function GET(request: Request) {
  try {
    const auth = await verifySupabaseBearerUser(request);
    if (!auth.ok) return auth.response;

    const rateLimit = consumePushRateLimit(
      `shares:list:${auth.user.id}`,
      60,
      5 * 60 * 1000
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        {
          ok: false,
          error: "Muitas requisições em sequência. Aguarde alguns instantes.",
        },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return jsonNoStore(
        { ok: false, error: "Serviço administrativo indisponível." },
        503
      );
    }

    const userId = auth.user.id;
    const userEmail = auth.user.email?.trim().toLowerCase() ?? null;

    const [ownedRes, memberRes, pendingEmailRes] = await Promise.all([
      admin
        .from("workspace_shares")
        .select(
          "id, owner_id, member_id, member_email, invite_token, role, allowed_modules, status, created_at, updated_at"
        )
        .eq("owner_id", userId)
        .in("status", ["pending", "accepted"])
        .order("created_at", { ascending: false }),
      admin
        .from("workspace_shares")
        .select(
          "id, owner_id, member_id, member_email, invite_token, role, allowed_modules, status, created_at, updated_at"
        )
        .eq("member_id", userId)
        .eq("status", "accepted")
        .order("updated_at", { ascending: false }),
      userEmail
        ? admin
            .from("workspace_shares")
            .select(
              "id, owner_id, member_id, member_email, invite_token, role, allowed_modules, status, created_at, updated_at"
            )
            .eq("status", "pending")
            .is("member_id", null)
            .eq("member_email", userEmail)
            .neq("owner_id", userId)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (
      isMissingTableError(ownedRes.error?.code) ||
      isMissingTableError(memberRes.error?.code)
    ) {
      return jsonNoStore(
        {
          ok: true,
          myShares: [],
          sharedWithMe: [],
          pendingInvitesForMe: [],
        },
        200
      );
    }

    if (ownedRes.error || memberRes.error || pendingEmailRes.error) {
      console.error("[Shares GET] Erro ao consultar compartilhamentos:", {
        ownedErr: ownedRes.error?.code,
        memberErr: memberRes.error?.code,
        pendingErr: pendingEmailRes.error?.code,
      });
      return jsonNoStore(
        {
          ok: false,
          error: "Não foi possível carregar os compartilhamentos agora.",
        },
        500
      );
    }

    const ownedRows = (ownedRes.data ?? []) as RawShareRow[];
    const memberRows = (memberRes.data ?? []) as RawShareRow[];
    const pendingRows = (pendingEmailRes.data ?? []) as RawShareRow[];

    const sharedOwnerIds = Array.from(
      new Set(memberRows.map((row) => row.owner_id))
    );

    interface AcceptedPeerRow {
      id: string;
      owner_id: string;
      member_id: string | null;
      role: string;
      allowed_modules: string[] | null;
    }

    const acceptedShareIdsByOwner = new Map<string, string[]>();
    const acceptedPeersByOwner = new Map<string, AcceptedPeerRow[]>();

    if (sharedOwnerIds.length > 0) {
      const { data: sharedOwnerAcceptedRows } = await admin
        .from("workspace_shares")
        .select("id, owner_id, member_id, role, allowed_modules")
        .in("owner_id", sharedOwnerIds)
        .eq("status", "accepted");

      if (Array.isArray(sharedOwnerAcceptedRows)) {
        for (const r of sharedOwnerAcceptedRows as AcceptedPeerRow[]) {
          const oid = typeof r.owner_id === "string" ? r.owner_id : "";
          const sid = typeof r.id === "string" ? r.id : "";
          if (!oid || !sid) continue;
          const idList = acceptedShareIdsByOwner.get(oid) ?? [];
          idList.push(sid);
          acceptedShareIdsByOwner.set(oid, idList);

          const peerList = acceptedPeersByOwner.get(oid) ?? [];
          peerList.push(r);
          acceptedPeersByOwner.set(oid, peerList);
        }
      }
    }

    const callerAllowedSetByOwner = new Map<string, Set<string>>();
    for (const row of memberRows) {
      const mods = sanitizeAllowedModules(row.allowed_modules);
      const set = callerAllowedSetByOwner.get(row.owner_id) ?? new Set<string>();
      for (const m of mods) set.add(m);
      callerAllowedSetByOwner.set(row.owner_id, set);
    }

    const userIdsToResolve: string[] = [userId];
    for (const row of [...ownedRows, ...memberRows, ...pendingRows]) {
      userIdsToResolve.push(row.owner_id);
      if (row.member_id) userIdsToResolve.push(row.member_id);
    }
    for (const [oid, peerList] of acceptedPeersByOwner.entries()) {
      const callerSet = callerAllowedSetByOwner.get(oid);
      if (!callerSet || callerSet.size === 0) continue;
      for (const peer of peerList) {
        if (!peer.member_id) continue;
        const peerMods = sanitizeAllowedModules(peer.allowed_modules);
        if (peerMods.some((mod) => callerSet.has(mod))) {
          userIdsToResolve.push(peer.member_id);
        }
      }
    }

    const profileMap = await resolveUserDisplayProfiles(admin, userIdsToResolve);

    const myAcceptedShareIds = ownedRows
      .filter((row) => row.status === "accepted")
      .map((row) => row.id);
    const myRealtimeTopic =
      myAcceptedShareIds.length > 0
        ? computeRealtimeRoomTopic(userId, myAcceptedShareIds)
        : null;

    const myShares: WorkspaceShareItem[] = ownedRows.map((row) => {
      const ownerInfo = profileMap.get(row.owner_id);
      const memberInfo = row.member_id ? profileMap.get(row.member_id) : null;
      return {
        id: row.id,
        ownerId: row.owner_id,
        ownerName: ownerInfo?.name ?? "Você",
        memberId: row.member_id,
        memberName: memberInfo?.name ?? null,
        memberEmail: row.member_email ?? memberInfo?.email ?? null,
        inviteToken: row.invite_token,
        role: isValidShareRole(row.role) ? row.role : "viewer",
        allowedModules: sanitizeAllowedModules(row.allowed_modules),
        status: (row.status as ShareStatus) || "pending",
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });

    const sharedWithMe: SharedWorkspaceSummary[] = memberRows.map((row) => {
      const ownerInfo = profileMap.get(row.owner_id);
      const ownerName = ownerInfo?.name ?? "Espaço compartilhado";
      const callerAllowedModules = sanitizeAllowedModules(row.allowed_modules);
      const callerAllowedSet = new Set(callerAllowedModules);
      const ownerAcceptedIds = acceptedShareIdsByOwner.get(row.owner_id) ?? [
        row.id,
      ];

      // Build participants filtered strictly by intersection with caller's allowed_modules
      const participants: WorkspaceParticipant[] = [
        {
          id: row.owner_id,
          name: ownerName,
          initials: computeParticipantInitials(ownerName),
          role: "owner",
          allowedModules: [...callerAllowedModules],
        },
      ];
      const seenParticipantIds = new Set<string>([row.owner_id]);

      const peerRows = acceptedPeersByOwner.get(row.owner_id) ?? [];
      for (const peer of peerRows) {
        const peerMemberId =
          typeof peer.member_id === "string" ? peer.member_id.trim() : "";
        if (!peerMemberId || seenParticipantIds.has(peerMemberId)) continue;

        const peerAllowed = sanitizeAllowedModules(peer.allowed_modules);
        const intersected = peerAllowed.filter((mod) =>
          callerAllowedSet.has(mod)
        );
        if (intersected.length === 0) continue;

        seenParticipantIds.add(peerMemberId);
        const peerInfo = profileMap.get(peerMemberId);
        const peerName = peerInfo?.name ?? "Colaborador";
        participants.push({
          id: peerMemberId,
          name: peerName,
          initials: computeParticipantInitials(peerName),
          role: isValidShareRole(peer.role) ? peer.role : "viewer",
          allowedModules: intersected,
        });
      }

      return {
        shareId: row.id,
        ownerId: row.owner_id,
        ownerName,
        ownerEmail: maskEmail(ownerInfo?.email),
        role: isValidShareRole(row.role) ? row.role : "viewer",
        allowedModules: callerAllowedModules,
        joinedAt: row.updated_at || row.created_at,
        realtimeTopic: computeRealtimeRoomTopic(row.owner_id, ownerAcceptedIds),
        participants,
      };
    });

    const pendingInvitesForMe: PendingInviteForMe[] = pendingRows.map((row) => {
      const ownerInfo = profileMap.get(row.owner_id);
      return {
        id: row.id,
        ownerId: row.owner_id,
        ownerName: ownerInfo?.name ?? "Usuário",
        inviteToken: row.invite_token,
        role: isValidShareRole(row.role) ? row.role : "viewer",
        allowedModules: sanitizeAllowedModules(row.allowed_modules),
        createdAt: row.created_at,
      };
    });

    return jsonNoStore(
      {
        ok: true,
        myShares,
        sharedWithMe,
        pendingInvitesForMe,
        myRealtimeTopic,
      },
      200
    );
  } catch (err) {
    console.error("[Shares GET] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao listar compartilhamentos."),
    });
    return jsonNoStore(
      {
        ok: false,
        error: "Erro inesperado ao consultar compartilhamentos.",
      },
      500
    );
  }
}

export async function POST(request: Request) {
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
      `shares:create:${auth.user.id}`,
      25,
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
    const mode = payload.mode === "email" ? "email" : payload.mode === "link" ? "link" : null;
    if (!mode) {
      return jsonNoStore(
        { ok: false, error: "Modo de convite inválido." },
        400
      );
    }

    const role: ShareRole = isValidShareRole(payload.role)
      ? payload.role
      : "viewer";
    const allowedModules = sanitizeAllowedModules(payload.allowedModules);
    if (allowedModules.length === 0) {
      return jsonNoStore(
        { ok: false, error: "Selecione pelo menos uma área para compartilhar." },
        400
      );
    }

    let normalizedMemberEmail: string | null = null;
    if (mode === "email") {
      normalizedMemberEmail = normalizeEmail(
        payload.memberEmail ?? payload.email
      );
      if (!normalizedMemberEmail) {
        return jsonNoStore(
          { ok: false, error: "Informe um endereço de e-mail válido." },
          400
        );
      }
      if (
        auth.user.email &&
        auth.user.email.trim().toLowerCase() === normalizedMemberEmail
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

    const nowIso = new Date().toISOString();
    const origin = getRequestOrigin(request);

    // For email invites, update existing active/pending share instead of duplicating
    if (mode === "email" && normalizedMemberEmail) {
      const { data: existingRows, error: findErr } = await admin
        .from("workspace_shares")
        .select(
          "id, owner_id, member_id, member_email, invite_token, role, allowed_modules, status, created_at, updated_at"
        )
        .eq("owner_id", auth.user.id)
        .in("status", ["pending", "accepted"])
        .eq("member_email", normalizedMemberEmail)
        .limit(1);

      if (!findErr && Array.isArray(existingRows) && existingRows.length > 0) {
        const existing = existingRows[0] as RawShareRow;
        const { data: updated, error: updateErr } = await admin
          .from("workspace_shares")
          .update({
            role,
            allowed_modules: allowedModules,
            updated_at: nowIso,
          })
          .eq("id", existing.id)
          .eq("owner_id", auth.user.id)
          .select(
            "id, owner_id, member_id, member_email, invite_token, role, allowed_modules, status, created_at, updated_at"
          )
          .single();

        if (updateErr || !updated) {
          console.error("[Shares POST] Falha ao atualizar convite existente:", {
            code: updateErr?.code,
          });
          return jsonNoStore(
            { ok: false, error: "Não foi possível atualizar o convite." },
            500
          );
        }

        const updatedRow = updated as RawShareRow;
        const profiles = await resolveUserDisplayProfiles(
          admin,
          updatedRow.member_id
            ? [updatedRow.owner_id, updatedRow.member_id]
            : [updatedRow.owner_id]
        );
        const ownerInfo = profiles.get(updatedRow.owner_id);
        const memberInfo = updatedRow.member_id
          ? profiles.get(updatedRow.member_id)
          : null;

        const share: WorkspaceShareItem = {
          id: updatedRow.id,
          ownerId: updatedRow.owner_id,
          ownerName: ownerInfo?.name ?? "Você",
          memberId: updatedRow.member_id,
          memberName: memberInfo?.name ?? null,
          memberEmail: updatedRow.member_email ?? memberInfo?.email ?? null,
          inviteToken: updatedRow.invite_token,
          role: isValidShareRole(updatedRow.role) ? updatedRow.role : role,
          allowedModules: sanitizeAllowedModules(updatedRow.allowed_modules),
          status: (updatedRow.status as ShareStatus) || "pending",
          createdAt: updatedRow.created_at,
          updatedAt: updatedRow.updated_at,
        };

        return jsonNoStore(
          {
            ok: true,
            updatedExisting: true,
            share,
            inviteUrl: `${origin}/convite/${share.inviteToken}`,
          },
          200
        );
      }
    }

    const inviteToken = randomBytes(24).toString("base64url");
    const { data: inserted, error: insertError } = await admin
      .from("workspace_shares")
      .insert({
        owner_id: auth.user.id,
        member_id: null,
        member_email: normalizedMemberEmail,
        invite_token: inviteToken,
        role,
        allowed_modules: allowedModules,
        status: "pending",
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select(
        "id, owner_id, member_id, member_email, invite_token, role, allowed_modules, status, created_at, updated_at"
      )
      .single();

    if (insertError || !inserted) {
      console.error("[Shares POST] Falha ao criar convite:", {
        code: insertError?.code,
      });
      return jsonNoStore(
        { ok: false, error: "Não foi possível criar o convite agora." },
        500
      );
    }

    const insertedRow = inserted as RawShareRow;
    const profiles = await resolveUserDisplayProfiles(admin, [auth.user.id]);
    const ownerInfo = profiles.get(auth.user.id);

    const share: WorkspaceShareItem = {
      id: insertedRow.id,
      ownerId: insertedRow.owner_id,
      ownerName: ownerInfo?.name ?? "Você",
      memberId: null,
      memberName: null,
      memberEmail: insertedRow.member_email,
      inviteToken: insertedRow.invite_token,
      role: isValidShareRole(insertedRow.role) ? insertedRow.role : role,
      allowedModules: sanitizeAllowedModules(insertedRow.allowed_modules),
      status: "pending",
      createdAt: insertedRow.created_at,
      updatedAt: insertedRow.updated_at,
    };

    return jsonNoStore(
      {
        ok: true,
        share,
        inviteUrl: `${origin}/convite/${share.inviteToken}`,
      },
      201
    );
  } catch (err) {
    console.error("[Shares POST] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao criar convite."),
    });
    return jsonNoStore(
      { ok: false, error: "Erro inesperado ao criar convite." },
      500
    );
  }
}
