import { migrateState } from "@/lib/storage/local-storage-repo";
import type { AppState } from "@/lib/storage/types";
import {
  consumePushRateLimit,
  createAdminSupabaseClient,
  formatServerError,
  isSameOriginRequest,
  jsonNoStore,
  normalizeTimezone,
  verifySupabaseBearerUser,
} from "@/lib/push/server";
import {
  buildGoogleCalendarEventPayload,
  googleCalendarApiRequest,
  isValidDateKey,
  isValidGoogleEventId,
} from "@/lib/google-calendar/server";

const SYNC_RATE_LIMIT_MAX = 15;
const SYNC_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const MAX_LIST_PAGES = 10;

interface GoogleEventDateSpec {
  date?: string | null;
  dateTime?: string | null;
  timeZone?: string | null;
}

interface GoogleEventListItem {
  id?: string;
  status?: string;
  summary?: string;
  description?: string;
  transparency?: string;
  start?: GoogleEventDateSpec;
  end?: GoogleEventDateSpec;
  recurrence?: string[];
  extendedProperties?: {
    private?: Record<string, string>;
  };
}

function sameDateSpec(
  existing: GoogleEventDateSpec | undefined,
  desired: GoogleEventDateSpec | undefined
): boolean {
  if (!existing || !desired) return false;

  const desiredIsTimed =
    typeof desired.dateTime === "string" && desired.dateTime.length > 0;

  if (desiredIsTimed) {
    if (existing.date) return false;
    if (typeof existing.dateTime !== "string") return false;
    const sameLocalDt =
      existing.dateTime.slice(0, 19) === desired.dateTime!.slice(0, 19);
    const sameTz =
      !desired.timeZone ||
      !existing.timeZone ||
      existing.timeZone === desired.timeZone;
    return sameLocalDt && sameTz;
  }

  if (existing.dateTime) return false;
  return (existing.date ?? "") === (desired.date ?? "");
}

function sameRecurrence(
  existing: string[] | undefined,
  desired: string[] | undefined
): boolean {
  const a = Array.isArray(existing) ? existing : [];
  const b = Array.isArray(desired) ? desired : [];
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function hasEventChanged(
  existing: GoogleEventListItem,
  payload: Record<string, unknown>
): boolean {
  const desiredSummary =
    typeof payload.summary === "string" ? payload.summary : "";
  const desiredDescription =
    typeof payload.description === "string" ? payload.description : "";
  const desiredTransparency =
    typeof payload.transparency === "string" ? payload.transparency : "opaque";
  const desiredStart = payload.start as GoogleEventDateSpec | undefined;
  const desiredEnd = payload.end as GoogleEventDateSpec | undefined;
  const desiredRecurrence = Array.isArray(payload.recurrence)
    ? (payload.recurrence as string[])
    : [];

  if ((existing.summary ?? "") !== desiredSummary) return true;
  if ((existing.description ?? "") !== desiredDescription) return true;
  if ((existing.transparency || "opaque") !== desiredTransparency) return true;
  if (!sameDateSpec(existing.start, desiredStart)) return true;
  if (!sameDateSpec(existing.end, desiredEnd)) return true;
  if (!sameRecurrence(existing.recurrence, desiredRecurrence)) return true;

  return false;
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
      `gcal:sync:${auth.user.id}`,
      SYNC_RATE_LIMIT_MAX,
      SYNC_RATE_LIMIT_WINDOW_MS
    );
    if (!rateLimit.allowed) {
      return jsonNoStore(
        {
          ok: false,
          error:
            "Muitas sincronizações em sequência. Aguarde alguns minutos e tente novamente.",
        },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) }
      );
    }

    let rawTimeZone: unknown = undefined;
    try {
      const body: unknown = await request.json();
      if (body && typeof body === "object" && !Array.isArray(body)) {
        rawTimeZone = (body as Record<string, unknown>).timezone;
      }
    } catch {
      // Optional JSON body
    }

    const timeZone = normalizeTimezone(rawTimeZone);
    const adminClient = createAdminSupabaseClient();
    if (!adminClient) {
      return jsonNoStore(
        { ok: false, error: "Serviço administrativo indisponível." },
        503
      );
    }

    const { data: workspaceRow, error: workspaceError } = await adminClient
      .from("user_workspace")
      .select("state")
      .eq("user_id", auth.user.id)
      .maybeSingle();

    if (workspaceError && workspaceError.code !== "PGRST116") {
      console.error("[GoogleCalendar Sync] Falha ao ler workspace:", {
        code: workspaceError.code,
        message: workspaceError.message,
      });
      return jsonNoStore(
        {
          ok: false,
          error: "Não foi possível carregar suas tarefas para sincronizar.",
        },
        500
      );
    }

    const rawState = workspaceRow?.state;
    const state: AppState | null =
      rawState && typeof rawState === "object" && !Array.isArray(rawState)
        ? migrateState(rawState as Partial<AppState>)
        : null;

    if (!state) {
      const syncedAt = new Date().toISOString();
      await adminClient
        .from("google_calendar_tokens")
        .update({ last_synced_at: syncedAt, updated_at: syncedAt })
        .eq("user_id", auth.user.id);

      return jsonNoStore(
        {
          ok: true,
          created: 0,
          updated: 0,
          deleted: 0,
          syncedAt,
          taskEventIds: {},
        },
        200
      );
    }

    // List all existing Creative Life events across pages (up to safety cap)
    const existingEvents: GoogleEventListItem[] = [];
    let nextPageToken: string | undefined = undefined;

    for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
      const basePath =
        "/calendars/primary/events?privateExtendedProperty=source%3Dcreative-life&maxResults=250&singleEvents=false";
      const pagePath = nextPageToken
        ? `${basePath}&pageToken=${encodeURIComponent(nextPageToken)}`
        : basePath;

      const listResult = await googleCalendarApiRequest(
        adminClient,
        auth.user.id,
        pagePath,
        { method: "GET" }
      );

      if (!listResult.ok) {
        return jsonNoStore(
          { ok: false, error: listResult.error },
          listResult.status
        );
      }

      if (!listResult.response.ok) {
        console.error("[GoogleCalendar Sync] Falha ao listar eventos:", {
          status: listResult.response.status,
          page,
        });
        return jsonNoStore(
          {
            ok: false,
            error: "Não foi possível listar eventos no Google Agenda.",
          },
          502
        );
      }

      const listJson = (await listResult.response.json().catch(() => null)) as {
        items?: GoogleEventListItem[];
        nextPageToken?: string;
      } | null;

      if (Array.isArray(listJson?.items)) {
        for (const item of listJson.items) {
          if (item.status !== "cancelled" && isValidGoogleEventId(item.id)) {
            existingEvents.push(item);
          }
        }
      }

      if (typeof listJson?.nextPageToken === "string" && listJson.nextPageToken) {
        nextPageToken = listJson.nextPageToken;
      } else {
        break;
      }
    }

    const eventById = new Map<string, GoogleEventListItem>();
    const eventsByTaskId = new Map<string, GoogleEventListItem[]>();

    for (const ev of existingEvents) {
      if (!isValidGoogleEventId(ev.id)) continue;
      eventById.set(ev.id, ev);
      const taskId = ev.extendedProperties?.private?.creativeLifeTaskId;
      if (typeof taskId === "string" && taskId.trim()) {
        const list = eventsByTaskId.get(taskId) ?? [];
        list.push(ev);
        eventsByTaskId.set(taskId, list);
      }
    }

    let created = 0;
    let updated = 0;
    let deleted = 0;

    const taskEventIds: Record<string, string | null> = {};
    const changedEventIds: Record<string, string | null> = {};
    const keptEventIds = new Set<string>();
    const validDatedTaskIds = new Set<string>();

    for (const task of state.tasks) {
      const safeTaskEventId = isValidGoogleEventId(task.googleEventId)
        ? task.googleEventId
        : null;

      if (!isValidDateKey(task.dateKey)) {
        if (task.googleEventId) {
          taskEventIds[task.id] = null;
          changedEventIds[task.id] = null;
        }
        continue;
      }

      const normalizedTask = {
        ...task,
        dateKey: task.dateKey.trim(),
      };
      validDatedTaskIds.add(normalizedTask.id);

      const isRecurring = Boolean(
        normalizedTask.recurrence && normalizedTask.recurrence.type !== "none"
      );

      const candidates = eventsByTaskId.get(normalizedTask.id) ?? [];
      const canonicalRemote =
        (safeTaskEventId ? eventById.get(safeTaskEventId) : undefined) ??
        candidates[0];
      const existingEventId = canonicalRemote?.id ?? safeTaskEventId;

      // Skip creating brand-new events for already-completed non-recurring tasks
      if (!isRecurring && normalizedTask.completed && !existingEventId) {
        continue;
      }

      if (existingEventId) {
        const patchPayload = buildGoogleCalendarEventPayload(
          normalizedTask,
          timeZone,
          "patch"
        );

        // Skip PATCH if the existing remote event already matches desired fields
        if (canonicalRemote && !hasEventChanged(canonicalRemote, patchPayload)) {
          keptEventIds.add(existingEventId);
          taskEventIds[normalizedTask.id] = existingEventId;
          if (normalizedTask.googleEventId !== existingEventId) {
            changedEventIds[normalizedTask.id] = existingEventId;
          }
          continue;
        }

        const patchResult = await googleCalendarApiRequest(
          adminClient,
          auth.user.id,
          `/calendars/primary/events/${encodeURIComponent(existingEventId)}`,
          {
            method: "PATCH",
            body: JSON.stringify(patchPayload),
          }
        );

        if (!patchResult.ok) {
          return jsonNoStore(
            { ok: false, error: patchResult.error },
            patchResult.status
          );
        }

        if (patchResult.response.ok) {
          const patched = (await patchResult.response
            .json()
            .catch(() => null)) as { id?: string } | null;
          const finalId = isValidGoogleEventId(patched?.id)
            ? patched.id
            : existingEventId;
          updated += 1;
          keptEventIds.add(finalId);
          taskEventIds[normalizedTask.id] = finalId;
          if (normalizedTask.googleEventId !== finalId) {
            changedEventIds[normalizedTask.id] = finalId;
          }
          continue;
        }

        // Recreate only if remotely deleted (404/410)
        if (
          patchResult.response.status !== 404 &&
          patchResult.response.status !== 410
        ) {
          console.error("[GoogleCalendar Sync] Falha ao atualizar evento:", {
            status: patchResult.response.status,
          });
          if (canonicalRemote?.id) {
            keptEventIds.add(canonicalRemote.id);
          }
          continue;
        }

        // If completed non-recurring and deleted remotely, clear local link instead of recreating
        if (!isRecurring && normalizedTask.completed) {
          if (normalizedTask.googleEventId) {
            taskEventIds[normalizedTask.id] = null;
            changedEventIds[normalizedTask.id] = null;
          }
          continue;
        }
      }

      const createPayload = buildGoogleCalendarEventPayload(
        normalizedTask,
        timeZone,
        "create"
      );

      const createResult = await googleCalendarApiRequest(
        adminClient,
        auth.user.id,
        "/calendars/primary/events",
        {
          method: "POST",
          body: JSON.stringify(createPayload),
        }
      );

      if (!createResult.ok) {
        return jsonNoStore(
          { ok: false, error: createResult.error },
          createResult.status
        );
      }

      if (createResult.response.ok) {
        const createdJson = (await createResult.response
          .json()
          .catch(() => null)) as { id?: string } | null;
        if (isValidGoogleEventId(createdJson?.id)) {
          created += 1;
          keptEventIds.add(createdJson.id);
          taskEventIds[normalizedTask.id] = createdJson.id;
          changedEventIds[normalizedTask.id] = createdJson.id;
        }
      } else {
        console.error("[GoogleCalendar Sync] Falha ao criar evento:", {
          status: createResult.response.status,
        });
      }
    }

    // Delete orphaned events (task removed/undated) AND extra duplicate events for the same task
    for (const ev of existingEvents) {
      if (!isValidGoogleEventId(ev.id)) continue;
      const linkedTaskId = ev.extendedProperties?.private?.creativeLifeTaskId;
      if (!linkedTaskId) continue;

      const isOrphan = !validDatedTaskIds.has(linkedTaskId);
      const isExtraDuplicate =
        validDatedTaskIds.has(linkedTaskId) && !keptEventIds.has(ev.id);

      if (!isOrphan && !isExtraDuplicate) {
        continue;
      }

      const deleteResult = await googleCalendarApiRequest(
        adminClient,
        auth.user.id,
        `/calendars/primary/events/${encodeURIComponent(ev.id)}`,
        { method: "DELETE" }
      );

      if (!deleteResult.ok) {
        continue;
      }

      if (
        deleteResult.response.ok ||
        deleteResult.response.status === 404 ||
        deleteResult.response.status === 410
      ) {
        deleted += 1;
      } else {
        console.error("[GoogleCalendar Sync] Falha ao excluir evento:", {
          status: deleteResult.response.status,
        });
      }
    }

    const syncedAt = new Date().toISOString();

    // P1-1: Re-read latest workspace and merge ONLY googleEventId onto existing tasks
    if (Object.keys(changedEventIds).length > 0) {
      const { data: latestRow, error: latestError } = await adminClient
        .from("user_workspace")
        .select("state")
        .eq("user_id", auth.user.id)
        .maybeSingle();

      if (
        !latestError &&
        latestRow?.state &&
        typeof latestRow.state === "object" &&
        !Array.isArray(latestRow.state)
      ) {
        const latestStateObj = latestRow.state as Record<string, unknown>;
        if (Array.isArray(latestStateObj.tasks)) {
          let mergedAny = false;
          const mergedTasks = latestStateObj.tasks.map((rawTask) => {
            if (!rawTask || typeof rawTask !== "object" || Array.isArray(rawTask)) {
              return rawTask;
            }
            const taskObj = rawTask as Record<string, unknown>;
            const id = typeof taskObj.id === "string" ? taskObj.id : "";
            if (
              !id ||
              !Object.prototype.hasOwnProperty.call(changedEventIds, id)
            ) {
              return rawTask;
            }
            const nextEventId = changedEventIds[id];
            const currentEventId =
              typeof taskObj.googleEventId === "string"
                ? taskObj.googleEventId
                : null;
            if (currentEventId === nextEventId) {
              return rawTask;
            }
            mergedAny = true;
            if (nextEventId === null) {
              const copy = { ...taskObj };
              delete copy.googleEventId;
              return copy;
            }
            return {
              ...taskObj,
              googleEventId: nextEventId,
            };
          });

          if (mergedAny) {
            const { error: saveWorkspaceError } = await adminClient
              .from("user_workspace")
              .update({
                state: {
                  ...latestStateObj,
                  tasks: mergedTasks,
                },
                updated_at: syncedAt,
              })
              .eq("user_id", auth.user.id);

            if (saveWorkspaceError) {
              console.error(
                "[GoogleCalendar Sync] Falha ao persistir googleEventIds:",
                {
                  code: saveWorkspaceError.code,
                  message: saveWorkspaceError.message,
                }
              );
            }
          }
        }
      }
    }

    const { error: tokenUpdateError } = await adminClient
      .from("google_calendar_tokens")
      .update({
        last_synced_at: syncedAt,
        updated_at: syncedAt,
      })
      .eq("user_id", auth.user.id);

    if (tokenUpdateError) {
      console.error(
        "[GoogleCalendar Sync] Falha ao atualizar last_synced_at:",
        {
          code: tokenUpdateError.code,
          message: tokenUpdateError.message,
        }
      );
    }

    return jsonNoStore(
      {
        ok: true,
        created,
        updated,
        deleted,
        syncedAt,
        taskEventIds,
      },
      200
    );
  } catch (err) {
    console.error("[GoogleCalendar Sync] Exceção inesperada:", {
      message: formatServerError(err, "Erro ao sincronizar Google Agenda."),
    });
    return jsonNoStore(
      {
        ok: false,
        error: "Erro inesperado ao sincronizar com o Google Agenda.",
      },
      500
    );
  }
}
