"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Droplets,
  ListChecks,
  Loader2,
  Send,
  Smartphone,
  Clock,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import { supabase } from "@/lib/supabase";
import {
  clearPushPromptDismissed,
  getBrowserTimezone,
  getCurrentBrowserPushSubscription,
  isWebPushSupported,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
} from "@/lib/push/client";
import { DEFAULT_PUSH_PREFS, type PushPrefs } from "@/lib/push/types";
import { trackEvent } from "@/lib/analytics/events";
import { GlassModal } from "@/components/ui/GlassModal";

const emptySubscribe = () => () => {};

const PREF_ROWS: Array<{
  key: keyof PushPrefs;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: "tasks",
    title: "Tarefas com horário",
    description: "Alerta nos 15 minutos anteriores à tarefa agendada.",
    icon: Clock,
  },
  {
    key: "habits",
    title: "Lembrete de hábitos",
    description: "Resumo às 20h se ainda houver hábitos pendentes no dia.",
    icon: ListChecks,
  },
  {
    key: "water",
    title: "Meta de água",
    description: "Lembrete às 15h se o consumo estiver abaixo de 50%.",
    icon: Droplets,
  },
];

async function getFreshAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

function NotificationsModalContent({
  isAutoPrompt,
  onActiveChange,
  onDismissNow,
}: {
  isAutoPrompt: boolean;
  onActiveChange?: (active: boolean) => void;
  onDismissNow: () => void;
}) {
  const { user, isSupabaseEnabled } = useAuth();
  const { isIosSafari, isStandalone } = usePwaInstall();

  const isSupported = useSyncExternalStore(
    emptySubscribe,
    isWebPushSupported,
    () => false
  );

  const vapidPublicKey =
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";

  const [isLoadingStatus, setIsLoadingStatus] = useState(true);
  const [isServerConfigured, setIsServerConfigured] = useState(
    Boolean(vapidPublicKey)
  );
  const [isDeviceActive, setIsDeviceActive] = useState(false);
  const [currentEndpoint, setCurrentEndpoint] = useState<string | null>(null);
  const [permissionState, setPermissionState] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [prefs, setPrefs] = useState<PushPrefs>(DEFAULT_PUSH_PREFS);
  const [isTogglingMaster, setIsTogglingMaster] = useState(false);
  const [savingPrefKey, setSavingPrefKey] = useState<keyof PushPrefs | null>(
    null
  );
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isCloudSignedIn = Boolean(isSupabaseEnabled && user);
  const needsIosInstall = isIosSafari && !isStandalone;

  useEffect(() => {
    let cancelled = false;

    async function loadStatus() {
      await Promise.resolve();
      if (cancelled) return;

      if (typeof window !== "undefined" && "Notification" in window) {
        setPermissionState(Notification.permission);
      } else {
        setPermissionState("unsupported");
      }

      if (!isCloudSignedIn) {
        if (!cancelled) {
          setIsDeviceActive(false);
          setCurrentEndpoint(null);
          setIsLoadingStatus(false);
          onActiveChange?.(false);
        }
        return;
      }

      const browserSub = await getCurrentBrowserPushSubscription();
      const browserEndpoint = browserSub?.endpoint ?? null;
      const token = await getFreshAccessToken();

      if (cancelled) return;

      if (!token) {
        setIsDeviceActive(false);
        setCurrentEndpoint(browserEndpoint);
        setIsLoadingStatus(false);
        return;
      }

      try {
        const headers: Record<string, string> = {
          Authorization: `Bearer ${token}`,
        };
        if (browserEndpoint) {
          headers["x-push-endpoint"] = browserEndpoint;
        }
        const res = await fetch("/api/push/subscribe", {
          method: "GET",
          headers,
        });

        const payload: unknown = await res.json().catch(() => null);
        if (cancelled) return;

        if (res.ok && payload && typeof payload === "object") {
          const data = payload as Record<string, unknown>;
          const configured = data.configured === true && Boolean(vapidPublicKey);
          const registered = Boolean(browserEndpoint && data.endpointRegistered);
          const serverPrefs =
            data.prefs && typeof data.prefs === "object"
              ? (data.prefs as Partial<PushPrefs>)
              : {};

          setIsServerConfigured(configured);
          setIsDeviceActive(registered);
          setCurrentEndpoint(browserEndpoint);
          setPrefs({
            tasks:
              typeof serverPrefs.tasks === "boolean"
                ? serverPrefs.tasks
                : DEFAULT_PUSH_PREFS.tasks,
            habits:
              typeof serverPrefs.habits === "boolean"
                ? serverPrefs.habits
                : DEFAULT_PUSH_PREFS.habits,
            water:
              typeof serverPrefs.water === "boolean"
                ? serverPrefs.water
                : DEFAULT_PUSH_PREFS.water,
          });
          onActiveChange?.(registered);
        } else if (!res.ok) {
          const errMsg =
            payload &&
            typeof payload === "object" &&
            typeof (payload as Record<string, unknown>).error === "string"
              ? String((payload as Record<string, unknown>).error)
              : `Erro HTTP ${res.status} ao consultar notificações.`;
          setFeedback({ type: "error", text: errMsg });
        }
      } catch {
        // Keep defaults on transient network error
      } finally {
        if (!cancelled) {
          setIsLoadingStatus(false);
        }
      }
    }

    void loadStatus();

    return () => {
      cancelled = true;
    };
  }, [isCloudSignedIn, onActiveChange, vapidPublicKey]);

  const handleToggleMaster = async () => {
    if (isTogglingMaster || !isCloudSignedIn) return;
    setFeedback(null);
    setIsTogglingMaster(true);

    try {
      const token = await getFreshAccessToken();
      if (!token) {
        setFeedback({
          type: "error",
          text: "Sessão expirada. Entre novamente na sua conta.",
        });
        return;
      }

      if (isDeviceActive) {
        const endpoint = (await unsubscribeBrowserPush()) ?? currentEndpoint;
        const res = await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(endpoint ? { endpoint } : {}),
        });

        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          setFeedback({
            type: "error",
            text:
              errData.error ??
              "Não foi possível desativar as notificações agora.",
          });
          return;
        }

        setIsDeviceActive(false);
        setCurrentEndpoint(null);
        onActiveChange?.(false);
        setFeedback({
          type: "success",
          text: "Notificações desativadas neste dispositivo.",
        });
        return;
      }

      if (!vapidPublicKey) {
        setFeedback({
          type: "error",
          text: "Chave pública de notificações não configurada neste ambiente.",
        });
        return;
      }

      const subscription = await subscribeBrowserPush(vapidPublicKey);
      if (typeof window !== "undefined" && "Notification" in window) {
        setPermissionState(Notification.permission);
      }

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          subscription,
          prefs,
          timezone: getBrowserTimezone(),
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        prefs?: PushPrefs;
      };

      if (!res.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text:
            payload.error ?? "Não foi possível registrar este dispositivo.",
        });
        return;
      }

      setIsDeviceActive(true);
      setCurrentEndpoint(subscription.endpoint);
      if (payload.prefs) {
        setPrefs(payload.prefs);
      }
      clearPushPromptDismissed();
      onActiveChange?.(true);
      trackEvent("push_enabled", { auto_prompt: isAutoPrompt });
      setFeedback({
        type: "success",
        text: "Notificações ativadas neste dispositivo.",
      });
    } catch (err) {
      if (typeof window !== "undefined" && "Notification" in window) {
        setPermissionState(Notification.permission);
      }
      const message =
        err instanceof Error && err.message
          ? err.message
          : "Não foi possível atualizar as notificações.";
      setFeedback({ type: "error", text: message });
    } finally {
      setIsTogglingMaster(false);
    }
  };

  const handleTogglePref = async (key: keyof PushPrefs) => {
    if (!isCloudSignedIn || !isDeviceActive || savingPrefKey !== null) return;
    setFeedback(null);

    const previousPrefs = prefs;
    const nextPrefs: PushPrefs = {
      ...prefs,
      [key]: !prefs[key],
    };

    setPrefs(nextPrefs);
    setSavingPrefKey(key);

    try {
      const token = await getFreshAccessToken();
      if (!token) {
        setPrefs(previousPrefs);
        setFeedback({
          type: "error",
          text: "Sessão expirada. Entre novamente na sua conta.",
        });
        return;
      }

      const res = await fetch("/api/push/preferences", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prefs: nextPrefs,
          timezone: getBrowserTimezone(),
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };

      if (!res.ok || !payload.ok) {
        setPrefs(previousPrefs);
        setFeedback({
          type: "error",
          text:
            payload.error ??
            "Não foi possível salvar a preferência. Tente novamente.",
        });
      }
    } catch {
      setPrefs(previousPrefs);
      setFeedback({
        type: "error",
        text: "Erro de conexão ao salvar preferência.",
      });
    } finally {
      setSavingPrefKey(null);
    }
  };

  const handleSendTest = async () => {
    if (!isCloudSignedIn || !isDeviceActive || isSendingTest) return;
    setFeedback(null);
    setIsSendingTest(true);

    try {
      const token = await getFreshAccessToken();
      if (!token) {
        setFeedback({
          type: "error",
          text: "Sessão expirada. Entre novamente na sua conta.",
        });
        return;
      }

      const res = await fetch("/api/push/test", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(
          currentEndpoint ? { endpoint: currentEndpoint } : {}
        ),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        removedExpired?: number;
      };

      if (!res.ok || !payload.ok) {
        if ((payload.removedExpired ?? 0) > 0) {
          setIsDeviceActive(false);
          setCurrentEndpoint(null);
          onActiveChange?.(false);
        }
        setFeedback({
          type: "error",
          text:
            payload.error ??
            "Não foi possível enviar a notificação de teste agora.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: "Notificação de teste enviada! Confira a barra do seu dispositivo.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão ao enviar notificação de teste.",
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  const canActivate =
    isCloudSignedIn &&
    !needsIosInstall &&
    isSupported &&
    isServerConfigured &&
    permissionState !== "denied";

  return (
    <div className="space-y-5">
      {/* Contextual Platform / Account Notices */}
      {needsIosInstall && (
        <div className="flex items-start gap-3 rounded-2xl border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] p-4">
          <Smartphone className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent-purple-text)]" />
          <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-primary)]">
            No iPhone, adicione o Creative Life à Tela de Início para ativar
            notificações.
          </p>
        </div>
      )}

      {!needsIosInstall && !isCloudSignedIn && (
        <div className="flex items-start gap-3 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-4">
          <BellOff className="h-4 w-4 shrink-0 mt-0.5 text-[var(--text-secondary)]" />
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Entre com sua conta na nuvem para ativar lembretes push no celular e
            no computador.
          </p>
        </div>
      )}

      {!needsIosInstall && isCloudSignedIn && !isSupported && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
          <p className="text-xs leading-relaxed text-amber-800 dark:text-amber-200">
            Este navegador não oferece suporte a notificações Web Push. Use o
            Chrome, Edge, Firefox ou o app instalado na Tela de Início.
          </p>
        </div>
      )}

      {!needsIosInstall &&
        isCloudSignedIn &&
        isSupported &&
        permissionState === "denied" && (
          <div className="flex items-start gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-700 dark:text-red-400" />
            <p className="text-xs leading-relaxed text-red-800 dark:text-red-200">
              As notificações estão bloqueadas para este site. Libere a
              permissão nas configurações do navegador e tente novamente.
            </p>
          </div>
        )}

      {!needsIosInstall &&
        isCloudSignedIn &&
        isSupported &&
        !isLoadingStatus &&
        !isServerConfigured && (
          <div className="flex items-start gap-3 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-4">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[var(--text-secondary)]" />
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              O envio de notificações push ainda não está configurado neste
              ambiente.
            </p>
          </div>
        )}

      {/* Master Device Control */}
      <section className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                isDeviceActive
                  ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                  : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)]"
              }`}
            >
              {isDeviceActive ? (
                <BellRing className="h-4 w-4" />
              ) : (
                <Bell className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[var(--text-primary)]">
                Notificações neste dispositivo
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {isLoadingStatus
                  ? "Verificando status deste dispositivo..."
                  : isDeviceActive
                    ? "Ativas e prontas para enviar lembretes."
                    : "Desativadas neste navegador."}
              </p>
            </div>
          </div>

          {!isLoadingStatus && (
            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-display font-semibold ${
                isDeviceActive
                  ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                  : "border-[var(--border-glass)] bg-[var(--surface-hover)] text-[var(--text-secondary)]"
              }`}
            >
              {isDeviceActive ? "Ativas" : "Inativas"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={
              isLoadingStatus ||
              isTogglingMaster ||
              (!isDeviceActive && !canActivate)
            }
            onClick={handleToggleMaster}
            className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 font-display text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isDeviceActive
                ? "bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] text-[var(--text-primary)]"
                : "bg-[#B8FF00] hover:bg-[#b5f226] text-[#09090B] shadow-none"
            }`}
          >
            {isTogglingMaster ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>
                  {isDeviceActive ? "Desativando..." : "Ativando..."}
                </span>
              </>
            ) : isDeviceActive ? (
              <>
                <BellOff className="h-3.5 w-3.5" />
                <span>Desativar neste dispositivo</span>
              </>
            ) : (
              <>
                <BellRing className="h-3.5 w-3.5" />
                <span>Ativar notificações neste dispositivo</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!isDeviceActive || isSendingTest || isTogglingMaster}
            onClick={handleSendTest}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2.5 font-display text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {isSendingTest ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Enviando...</span>
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
                <span>Enviar teste</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* 3 Individual Preference Switches */}
      <section className="space-y-2.5">
        <p className="text-xs font-display font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          Tipos de lembrete
        </p>

        <div className="space-y-2.5">
          {PREF_ROWS.map((row) => {
            const Icon = row.icon;
            const enabled = prefs[row.key];
            const isSavingThis = savingPrefKey === row.key;
            const switchDisabled =
              !isDeviceActive || savingPrefKey !== null || isTogglingMaster;

            return (
              <div
                key={row.key}
                className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-4 flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                      enabled && isDeviceActive
                        ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                        : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                      {row.title}
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      {row.description}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={row.title}
                  disabled={switchDisabled}
                  onClick={() => void handleTogglePref(row.key)}
                  className={`mt-0.5 relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    enabled
                      ? "bg-[#B8FF00] border-[#B8FF00]"
                      : "bg-slate-300/80 dark:bg-white/15 border-black/10 dark:border-white/15"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
                      enabled
                        ? "bg-[#09090B] translate-x-[22px]"
                        : "bg-white dark:bg-zinc-300 translate-x-[3px]"
                    } ${isSavingThis ? "opacity-70" : ""}`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
            feedback.type === "error"
              ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
              : "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Discreet dismiss button when auto-opened on first visit / after reset */}
      {isAutoPrompt && !isDeviceActive && (
        <div className="pt-2 border-t border-[var(--border-glass)] flex justify-end">
          <button
            type="button"
            onClick={onDismissNow}
            className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 font-display text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            Agora não
          </button>
        </div>
      )}
    </div>
  );
}

export function NotificationsModal() {
  const {
    isNotificationsModalOpen,
    isNotificationsAutoPrompt,
    closeNotificationsModal,
    pushActiveOnDevice,
    setPushActiveOnDevice,
  } = useCreativeLife();

  const trackedOpenRef = useRef(false);

  useEffect(() => {
    if (isNotificationsModalOpen && !trackedOpenRef.current) {
      trackedOpenRef.current = true;
      trackEvent("push_prompt_shown", {
        auto_prompt: isNotificationsAutoPrompt,
      });
    } else if (!isNotificationsModalOpen) {
      trackedOpenRef.current = false;
    }
  }, [isNotificationsModalOpen, isNotificationsAutoPrompt]);

  const handleClose = () => {
    const dismissedAutoPrompt =
      isNotificationsAutoPrompt && !pushActiveOnDevice;
    if (dismissedAutoPrompt) {
      trackEvent("push_dismissed", { reason: "closed" });
    }
    closeNotificationsModal({
      recordDismiss: dismissedAutoPrompt,
    });
  };

  return (
    <GlassModal
      open={isNotificationsModalOpen}
      onClose={handleClose}
      title="Notificações"
      description="Configure alertas de tarefas, hábitos e meta de água neste dispositivo."
      maxWidthClass="max-w-lg"
    >
      {isNotificationsModalOpen && (
        <NotificationsModalContent
          isAutoPrompt={isNotificationsAutoPrompt}
          onActiveChange={setPushActiveOnDevice}
          onDismissNow={() => {
            trackEvent("push_dismissed", { reason: "later_button" });
            closeNotificationsModal({ recordDismiss: true });
          }}
        />
      )}
    </GlassModal>
  );
}
