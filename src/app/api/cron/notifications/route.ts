import {
  addDays,
  doesTaskOccurOnDate,
  isHabitCompleted,
  isTaskCompletedOnDate,
} from "@/lib/date-utils";
import { migrateState } from "@/lib/storage/local-storage-repo";
import type { AppState } from "@/lib/storage/types";
import {
  configureWebPush,
  createAdminSupabaseClient,
  formatServerError,
  jsonNoStore,
  normalizePushPrefs,
  normalizeTimezone,
  sendWebPushToSubscription,
  verifyCronSecret,
} from "@/lib/push/server";
import {
  DEFAULT_PUSH_PREFS,
  type PushNotificationPayload,
} from "@/lib/push/types";

interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  prefs: unknown;
  timezone: string | null;
  last_notified: unknown;
}

interface WorkspaceRow {
  user_id: string;
  state: unknown;
}

interface LocalClockParts {
  dateKey: string;
  yesterdayKey: string;
  hour: number;
  minute: number;
  totalMinutes: number;
}

function getLocalClock(now: Date, timeZone: string): LocalClockParts {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(now);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }

  const year = map.year ?? "2026";
  const month = map.month ?? "01";
  const day = map.day ?? "01";
  const hour = Number(map.hour ?? "0") % 24;
  const minute = Number(map.minute ?? "0") % 60;
  const dateKey = `${year}-${month}-${day}`;

  return {
    dateKey,
    yesterdayKey: addDays(dateKey, -1),
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
  };
}

function parseTimeToMinutes(rawTime: string | undefined): number | null {
  if (!rawTime) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(rawTime.trim());
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (
    !Number.isInteger(hh) ||
    !Number.isInteger(mm) ||
    hh < 0 ||
    hh > 23 ||
    mm < 0 ||
    mm > 59
  ) {
    return null;
  }
  return hh * 60 + mm;
}

function pruneLastNotified(
  raw: unknown,
  dateKey: string,
  yesterdayKey: string
): { map: Record<string, string>; pruned: boolean } {
  const map: Record<string, string> = {};
  let pruned = false;

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { map, pruned };
  }

  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (
      typeof value === "string" &&
      (key.endsWith(`:${dateKey}`) || key.endsWith(`:${yesterdayKey}`))
    ) {
      map[key] = value;
    } else {
      pruned = true;
    }
  }

  return { map, pruned };
}

function buildPendingNotifications(
  state: AppState,
  prefs: { tasks: boolean; habits: boolean; water: boolean },
  clock: LocalClockParts,
  lastNotified: Record<string, string>
): Array<{ dedupeKey: string; payload: PushNotificationPayload }> {
  const queue: Array<{ dedupeKey: string; payload: PushNotificationPayload }> =
    [];

  // 1. Scheduled tasks within the next 15 minutes
  if (prefs.tasks) {
    for (const task of state.tasks) {
      if (
        !task.time ||
        typeof task.title !== "string" ||
        !task.title.trim() ||
        !doesTaskOccurOnDate(task, clock.dateKey) ||
        isTaskCompletedOnDate(task, clock.dateKey)
      ) {
        continue;
      }

      const taskMinutes = parseTimeToMinutes(task.time);
      if (taskMinutes === null) continue;

      const diff = taskMinutes - clock.totalMinutes;
      if (diff < 0 || diff > 15) continue;

      const dedupeKey = `task:${task.id}:${clock.dateKey}`;
      if (lastNotified[dedupeKey]) continue;

      const body =
        diff === 0
          ? `${task.title} começa agora (${task.time}).`
          : `${task.title} às ${task.time} (em ${diff} min).`;

      queue.push({
        dedupeKey,
        payload: {
          title: "Tarefa agendada",
          body,
          url: "/?module=week",
          tag: dedupeKey,
        },
      });
    }
  }

  const dayLog = state.habitLogs[clock.dateKey] ?? {};

  // 2. Daily habits reminder at 20:00 local time if any active habit is pending
  if (prefs.habits && clock.hour === 20) {
    const dedupeKey = `habits:${clock.dateKey}`;
    if (!lastNotified[dedupeKey]) {
      const pendingHabits = state.habits.filter(
        (habit) =>
          !habit.hidden &&
          typeof habit.name === "string" &&
          !isHabitCompleted(habit, dayLog[habit.id])
      );
      if (pendingHabits.length > 0) {
        const firstHabitName = pendingHabits[0].name.trim() || "seu hábito";
        const body =
          pendingHabits.length === 1
            ? `Falta 1 hábito (${firstHabitName}) para fechar seu dia.`
            : `Faltam ${pendingHabits.length} hábitos para fechar seu dia no Creative Life.`;

        queue.push({
          dedupeKey,
          payload: {
            title: "Lembrete de hábitos",
            body,
            url: "/?module=habits",
            tag: dedupeKey,
          },
        });
      }
    }
  }

  // 3. Water hydration reminder at 15:00 local time if below 50% of daily target
  if (prefs.water && clock.hour === 15) {
    const dedupeKey = `water:${clock.dateKey}`;
    if (!lastNotified[dedupeKey]) {
      const waterHabit = state.habits.find(
        (habit) =>
          !habit.hidden &&
          (habit.isWater ||
            habit.id === "habit-agua" ||
            (typeof habit.name === "string" &&
              habit.name.toLowerCase() === "água"))
      );
      // Skip water reminder if the user intentionally hid or deleted the Water habit
      if (waterHabit) {
        const waterGoal =
          waterHabit.dailyTarget || state.profile.waterGoalMl || 2500;
        const intakeMl = dayLog[waterHabit.id] ?? 0;

        if (waterGoal > 0 && intakeMl / waterGoal < 0.5) {
          queue.push({
            dedupeKey,
            payload: {
              title: "Meta de hidratação",
              body: `Você registrou ${intakeMl}ml de ${waterGoal}ml hoje. Beba um copo de água agora.`,
              url: "/?module=overview",
              tag: dedupeKey,
            },
          });
        }
      }
    }
  }

  return queue;
}

export async function GET(request: Request) {
  const cronAuth = verifyCronSecret(request);
  if (!cronAuth.ok) return cronAuth.response;

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) {
    return jsonNoStore(
      { ok: false, error: "Serviço administrativo indisponível." },
      503
    );
  }

  const vapidConfig = configureWebPush();
  if (!vapidConfig.ok) {
    return jsonNoStore(
      { ok: false, error: vapidConfig.error },
      503
    );
  }

  try {
    const { data: subData, error: subError } = await adminClient
      .from("push_subscriptions")
      .select(
        "id, user_id, endpoint, p256dh, auth, prefs, timezone, last_notified"
      );

    if (subError) {
      const message = formatServerError(
        subError,
        "Não foi possível consultar assinaturas."
      );
      console.error("[GET /api/cron/notifications] Erro ao ler push_subscriptions:", subError);
      return jsonNoStore(
        { ok: false, error: message },
        500
      );
    }

    const subscriptions = (
      Array.isArray(subData) ? subData : []
    ) as PushSubscriptionRow[];

    if (subscriptions.length === 0) {
      return jsonNoStore(
        { ok: true, checked: 0, sent: 0, removedExpired: 0, skipped: 0 },
        200
      );
    }

    const uniqueUserIds = Array.from(
      new Set(subscriptions.map((sub) => sub.user_id))
    );

    const { data: workspaceData, error: workspaceError } = await adminClient
      .from("user_workspace")
      .select("user_id, state")
      .in("user_id", uniqueUserIds);

    if (workspaceError) {
      const message = formatServerError(
        workspaceError,
        "Não foi possível consultar workspaces."
      );
      console.error("[GET /api/cron/notifications] Erro ao ler user_workspace:", workspaceError);
      return jsonNoStore(
        { ok: false, error: message },
        500
      );
    }

    const stateByUserId = new Map<string, AppState>();
    for (const row of (workspaceData ?? []) as WorkspaceRow[]) {
      if (row.state && typeof row.state === "object" && !Array.isArray(row.state)) {
        stateByUserId.set(
          row.user_id,
          migrateState(row.state as Partial<AppState>)
        );
      }
    }

    const now = new Date();
    const nowIso = now.toISOString();
    let checked = 0;
    let sent = 0;
    let removedExpired = 0;
    let skipped = 0;

    for (const sub of subscriptions) {
      checked += 1;
      try {
        const userState = stateByUserId.get(sub.user_id);
        if (!userState) {
          skipped += 1;
          continue;
        }

        const prefs = normalizePushPrefs(sub.prefs, DEFAULT_PUSH_PREFS);
        const timeZone = normalizeTimezone(sub.timezone);
        const clock = getLocalClock(now, timeZone);
        const { map: nextLastNotified, pruned } = pruneLastNotified(
          sub.last_notified,
          clock.dateKey,
          clock.yesterdayKey
        );

        const pending = buildPendingNotifications(
          userState,
          prefs,
          clock,
          nextLastNotified
        );

        if (pending.length === 0) {
          skipped += 1;
          if (pruned) {
            const { error: pruneError } = await adminClient
              .from("push_subscriptions")
              .update({ last_notified: nextLastNotified })
              .eq("id", sub.id);
            if (pruneError) {
              console.error("[GET /api/cron/notifications] Erro ao podar last_notified:", pruneError);
            }
          }
          continue;
        }

        let isExpired = false;
        let deliveredAny = false;

        for (const item of pending) {
          const delivery = await sendWebPushToSubscription(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            item.payload
          );

          if (delivery.ok) {
            sent += 1;
            deliveredAny = true;
            nextLastNotified[item.dedupeKey] = nowIso;
          } else if (delivery.expired) {
            isExpired = true;
            removedExpired += 1;
            await adminClient
              .from("push_subscriptions")
              .delete()
              .eq("id", sub.id);
            break;
          }
        }

        if (!isExpired && (deliveredAny || pruned)) {
          const { error: saveNotifiedError } = await adminClient
            .from("push_subscriptions")
            .update({
              last_notified: nextLastNotified,
            })
            .eq("id", sub.id);
          if (saveNotifiedError) {
            console.error("[GET /api/cron/notifications] Erro ao salvar last_notified:", saveNotifiedError);
          }
        }
      } catch (subErr) {
        console.error("[GET /api/cron/notifications] Exceção ao processar assinatura:", subErr);
        skipped += 1;
      }
    }

    return jsonNoStore(
      {
        ok: true,
        checked,
        sent,
        removedExpired,
        skipped,
      },
      200
    );
  } catch (err) {
    const message = formatServerError(
      err,
      "Erro inesperado ao executar notificações."
    );
    console.error("[GET /api/cron/notifications] Exceção:", err);
    return jsonNoStore(
      { ok: false, error: message },
      500
    );
  }
}
