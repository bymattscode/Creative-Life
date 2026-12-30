"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Link2,
  Loader2,
  RefreshCw,
  Unlink,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { supabase } from "@/lib/supabase";

interface GoogleCalendarStatusState {
  configured: boolean;
  connected: boolean;
  googleEmail: string | null;
  syncEnabled: boolean;
  lastSyncedAt: string | null;
}

function formatLastSyncPtBr(iso: string | null): string {
  if (!iso) return "Ainda não sincronizado";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "Ainda não sincronizado";

  try {
    const formatted = new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(parsed);
    return `Última sincronização em ${formatted}`;
  } catch {
    return "Sincronizado recentemente";
  }
}

function formatSyncSummary(
  created: number,
  updated: number,
  deleted: number
): string {
  if (created === 0 && updated === 0 && deleted === 0) {
    return "Tudo já estava atualizado no seu Google Agenda.";
  }

  const parts: string[] = [];
  if (created > 0) {
    parts.push(`${created} ${created === 1 ? "criado" : "criados"}`);
  }
  if (updated > 0) {
    parts.push(`${updated} ${updated === 1 ? "atualizado" : "atualizados"}`);
  }
  if (deleted > 0) {
    parts.push(`${deleted} ${deleted === 1 ? "removido" : "removidos"}`);
  }

  return `Sincronização concluída: ${parts.join(", ")}.`;
}

export function GoogleCalendarSection() {
  const { user, isSupabaseEnabled } = useAuth();
  const {
    isSandbox,
    setGoogleCalendarSyncEnabled,
    syncGoogleCalendarNow,
  } = useCreativeLife();

  const [isLoading, setIsLoading] = useState(true);
  const [status, setStatus] = useState<GoogleCalendarStatusState>({
    configured: true,
    connected: false,
    googleEmail: null,
    syncEnabled: true,
    lastSyncedAt: null,
  });
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isTogglingAuto, setIsTogglingAuto] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    if (!supabase) return null;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token ?? null;
  }, []);

  const loadStatus = useCallback(async () => {
    if (!isSupabaseEnabled || !user || !supabase) {
      setIsLoading(false);
      return;
    }

    try {
      const token = await getAccessToken();
      if (!token) {
        setIsLoading(false);
        return;
      }

      const response = await fetch("/api/google-calendar/status", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      if (!response.ok) {
        setFeedback({
          type: "error",
          text: "Não foi possível consultar o status do Google Agenda.",
        });
        setIsLoading(false);
        return;
      }

      const payload = (await response.json()) as {
        ok?: boolean;
        configured?: boolean;
        connected?: boolean;
        googleEmail?: string | null;
        syncEnabled?: boolean;
        lastSyncedAt?: string | null;
      };

      if (payload?.ok) {
        const connected = Boolean(payload.connected);
        const syncEnabled = Boolean(payload.syncEnabled);
        setStatus({
          configured: payload.configured !== false,
          connected,
          googleEmail:
            typeof payload.googleEmail === "string"
              ? payload.googleEmail
              : null,
          syncEnabled,
          lastSyncedAt:
            typeof payload.lastSyncedAt === "string"
              ? payload.lastSyncedAt
              : null,
        });
        setGoogleCalendarSyncEnabled(connected && syncEnabled);
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão ao verificar o Google Agenda.",
      });
    } finally {
      setIsLoading(false);
    }
  }, [getAccessToken, isSupabaseEnabled, setGoogleCalendarSyncEnabled, user]);

  useEffect(() => {
    if (isSandbox) return;
    let cancelled = false;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      await loadStatus();
    })();

    return () => {
      cancelled = true;
    };
  }, [isSandbox, loadStatus]);

  if (isSandbox) {
    return null;
  }

  const handleConnect = async () => {
    setFeedback(null);
    setIsConnecting(true);

    try {
      const token = await getAccessToken();
      if (!token) {
        setFeedback({
          type: "error",
          text: "Sessão expirada. Entre novamente para conectar o Google Agenda.",
        });
        return;
      }

      const response = await fetch("/api/google-calendar/connect?mode=json", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        cache: "no-store",
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        authUrl?: string;
        error?: string;
      };

      if (
        !response.ok ||
        !payload.ok ||
        typeof payload.authUrl !== "string" ||
        !payload.authUrl.startsWith("https://accounts.google.com/")
      ) {
        setFeedback({
          type: "error",
          text:
            payload.error ||
            "Não foi possível iniciar a conexão com o Google Agenda.",
        });
        return;
      }

      window.location.assign(payload.authUrl);
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de rede ao conectar o Google Agenda.",
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleToggleAutoSync = async () => {
    if (isTogglingAuto || !status.connected) return;
    setFeedback(null);

    const nextValue = !status.syncEnabled;
    const previousValue = status.syncEnabled;

    setStatus((prev) => ({ ...prev, syncEnabled: nextValue }));
    setIsTogglingAuto(true);

    try {
      const token = await getAccessToken();
      if (!token) {
        setStatus((prev) => ({ ...prev, syncEnabled: previousValue }));
        setFeedback({
          type: "error",
          text: "Sessão expirada. Entre novamente para atualizar a preferência.",
        });
        return;
      }

      const response = await fetch("/api/google-calendar/status", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ syncEnabled: nextValue }),
        cache: "no-store",
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        syncEnabled?: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setStatus((prev) => ({ ...prev, syncEnabled: previousValue }));
        setFeedback({
          type: "error",
          text:
            payload.error ||
            "Não foi possível salvar a sincronização automática.",
        });
        return;
      }

      const confirmedValue = Boolean(payload.syncEnabled);
      setStatus((prev) => ({ ...prev, syncEnabled: confirmedValue }));
      setGoogleCalendarSyncEnabled(confirmedValue);
    } catch {
      setStatus((prev) => ({ ...prev, syncEnabled: previousValue }));
      setFeedback({
        type: "error",
        text: "Erro de conexão ao atualizar a sincronização automática.",
      });
    } finally {
      setIsTogglingAuto(false);
    }
  };

  const handleSyncNow = async () => {
    if (isSyncing || !status.connected) return;
    setFeedback(null);
    setIsSyncing(true);

    try {
      const result = await syncGoogleCalendarNow();

      if (!result.ok) {
        if (result.disconnected) {
          setStatus((prev) => ({
            ...prev,
            connected: false,
            googleEmail: null,
            lastSyncedAt: null,
          }));
        }
        setFeedback({
          type: "error",
          text: result.error,
        });
        return;
      }

      setStatus((prev) => ({
        ...prev,
        lastSyncedAt: result.syncedAt,
      }));

      setFeedback({
        type: "success",
        text: formatSyncSummary(result.created, result.updated, result.deleted),
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão durante a sincronização.",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    if (isDisconnecting) return;
    setFeedback(null);
    setIsDisconnecting(true);

    try {
      const token = await getAccessToken();
      if (!token) {
        setFeedback({
          type: "error",
          text: "Sessão expirada. Entre novamente para desconectar.",
        });
        return;
      }

      const response = await fetch("/api/google-calendar/disconnect", {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text:
            payload.error ||
            "Não foi possível desconectar o Google Agenda agora.",
        });
        return;
      }

      setConfirmDisconnect(false);
      setStatus((prev) => ({
        ...prev,
        connected: false,
        googleEmail: null,
        syncEnabled: true,
        lastSyncedAt: null,
      }));
      setGoogleCalendarSyncEnabled(false);
      setFeedback({
        type: "success",
        text: "Google Agenda desconectado com sucesso.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão ao desconectar o Google Agenda.",
      });
    } finally {
      setIsDisconnecting(false);
    }
  };

  return (
    <div className="space-y-3 pt-5 border-t border-[var(--border-glass)]">
      <div>
        <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
          Google Agenda
        </h3>
        <p className="text-xs text-[var(--text-secondary)]">
          Sincronize suas tarefas com horário direto no seu Google Agenda.
        </p>
      </div>

      {!isSupabaseEnabled || !user ? (
        <div className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] px-4 py-3.5 text-xs text-[var(--text-secondary)]">
          Entre com sua conta na nuvem para conectar e sincronizar tarefas com o Google Agenda.
        </div>
      ) : isLoading ? (
        <div className="flex items-center gap-3 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] px-4 py-4">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--text-secondary)]" />
          <span className="text-xs text-[var(--text-secondary)]">
            Verificando conexão com o Google Agenda...
          </span>
        </div>
      ) : (
        <div className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                  status.connected
                    ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                    : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)]"
                }`}
              >
                <Calendar className="h-4 w-4" />
              </span>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    Sincronização de eventos
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                      status.connected
                        ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                        : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        status.connected
                          ? "bg-[var(--accent-lime-fill)]"
                          : "bg-[var(--text-muted)]"
                      }`}
                    />
                    {status.connected ? "Conectado" : "Desconectado"}
                  </span>
                </div>

                {status.connected ? (
                  <div className="mt-1 space-y-0.5">
                    {status.googleEmail && (
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {status.googleEmail}
                      </p>
                    )}
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {formatLastSyncPtBr(status.lastSyncedAt)}
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Publique automaticamente tarefas agendadas, horários e recorrências na sua agenda principal.
                  </p>
                )}
              </div>
            </div>
          </div>

          {!status.connected ? (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={isConnecting || !status.configured}
                onClick={handleConnect}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-5 py-2.5 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isConnecting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Redirecionando...</span>
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5" />
                    <span>Conectar Google Agenda</span>
                  </>
                )}
              </button>

              {!status.configured && (
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Integração com o Google Agenda ainda não configurada neste ambiente.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Auto-sync toggle */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-glass)] px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Sincronização automática
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Atualiza eventos no Google Agenda ao criar, editar ou concluir tarefas.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={status.syncEnabled}
                  aria-label="Alternar sincronização automática com o Google Agenda"
                  disabled={isTogglingAuto}
                  onClick={handleToggleAutoSync}
                  className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer disabled:opacity-60 ${
                    status.syncEnabled
                      ? "bg-[#B8FF00]"
                      : "bg-[var(--border-strong)]"
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full transition-transform ${
                      status.syncEnabled
                        ? "translate-x-4 bg-[#09090B]"
                        : "translate-x-0 bg-white dark:bg-white/90"
                    }`}
                  />
                </button>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  disabled={isSyncing || isDisconnecting}
                  onClick={handleSyncNow}
                  className="inline-flex items-center gap-2 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-4 py-2 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`}
                  />
                  <span>
                    {isSyncing ? "Sincronizando..." : "Sincronizar agora"}
                  </span>
                </button>

                {!confirmDisconnect ? (
                  <button
                    type="button"
                    disabled={isSyncing || isDisconnecting}
                    onClick={() => setConfirmDisconnect(true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-red-500/40 hover:text-red-500 dark:hover:text-red-400 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Unlink className="h-3.5 w-3.5" />
                    <span>Desconectar</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isDisconnecting}
                      onClick={handleDisconnect}
                      className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isDisconnecting ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : null}
                      <span>Confirmar</span>
                    </button>
                    <button
                      type="button"
                      disabled={isDisconnecting}
                      onClick={() => setConfirmDisconnect(false)}
                      className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {feedback && (
            <div
              role={feedback.type === "error" ? "alert" : "status"}
              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                feedback.type === "success"
                  ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                  : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
