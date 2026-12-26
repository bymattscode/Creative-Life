"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { AuthError, Session, User } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  clearStateForKey,
  DEFAULT_STORAGE_KEY,
  getUserStorageKey,
} from "@/lib/storage";
import {
  getCurrentBrowserPushSubscription,
  unsubscribeBrowserPush,
} from "@/lib/push/client";
import {
  evaluatePasswordStrength,
  PASSWORD_POLICY_ERROR,
  sanitizeDisplayName,
} from "@/lib/password-policy";
import { LEGAL_LAST_UPDATED } from "@/config/legal";

const NEUTRAL_SIGNUP_CONFIRM_INFO =
  "Se este e-mail ainda não estiver cadastrado, enviamos um link de confirmação. Verifique sua caixa de entrada.";

async function cleanupDevicePushSubscription(
  accessToken?: string
): Promise<void> {
  try {
    const browserSub = await getCurrentBrowserPushSubscription();
    const endpoint = browserSub?.endpoint;
    if (endpoint && accessToken) {
      await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }
    await unsubscribeBrowserPush();
  } catch {
    // Best-effort cleanup; never block logout or account deletion
  }
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  info?: string;
}

export interface DeleteAccountResult extends AuthActionResult {
  deletedAuthUser?: boolean;
  requiresServiceRoleKey?: boolean;
}

export interface AuthContextValue {
  user: User | null;
  session: Session | null;
  isAuthLoading: boolean;
  isSupabaseEnabled: boolean;
  authDisplayName: string | null;
  authEmail: string | null;
  authAvatarUrl: string | null;
  authProviders: string[];
  signInWithGoogle: () => Promise<AuthActionResult>;
  signInWithEmail: (
    email: string,
    password: string
  ) => Promise<AuthActionResult>;
  signUpWithEmail: (
    email: string,
    password: string
  ) => Promise<AuthActionResult>;
  updateDisplayName: (fullName: string) => Promise<AuthActionResult>;
  updatePassword: (
    newPassword: string,
    currentPassword?: string
  ) => Promise<AuthActionResult>;
  deleteAccount: () => Promise<DeleteAccountResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const IPV4_LITERAL_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    const hostname = parsed.hostname.toLowerCase();
    if (
      !hostname ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "127.0.0.1" ||
      hostname === "[::1]" ||
      hostname === "::1" ||
      hostname.startsWith("[") ||
      hostname.includes(":") ||
      IPV4_LITERAL_RE.test(hostname)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractDisplayName(user: User | null): string | null {
  if (!user) return null;
  const meta = user.user_metadata;
  if (meta && typeof meta === "object") {
    const candidates = [meta.full_name, meta.name, meta.preferred_username];
    for (const candidate of candidates) {
      if (typeof candidate === "string" && candidate.trim().length > 0) {
        return candidate.trim();
      }
    }
  }
  return null;
}

function extractAvatarUrl(user: User | null): string | null {
  if (!user) return null;
  const meta = user.user_metadata;
  if (!meta || typeof meta !== "object") return null;
  return (
    sanitizeAvatarUrl(meta.avatar_url) ?? sanitizeAvatarUrl(meta.picture) ?? null
  );
}

function extractAuthProviders(user: User | null): string[] {
  if (!user) return [];
  const found = new Set<string>();

  const appMeta = user.app_metadata;
  if (appMeta && typeof appMeta === "object") {
    if (Array.isArray(appMeta.providers)) {
      for (const provider of appMeta.providers) {
        if (typeof provider === "string") {
          const normalized = provider.trim().toLowerCase();
          if (normalized === "google" || normalized === "email") {
            found.add(normalized);
          }
        }
      }
    }
    if (typeof appMeta.provider === "string") {
      const normalized = appMeta.provider.trim().toLowerCase();
      if (normalized === "google" || normalized === "email") {
        found.add(normalized);
      }
    }
  }

  if (Array.isArray(user.identities)) {
    for (const identity of user.identities) {
      if (typeof identity?.provider === "string") {
        const normalized = identity.provider.trim().toLowerCase();
        if (normalized === "google" || normalized === "email") {
          found.add(normalized);
        }
      }
    }
  }

  const ordered: string[] = [];
  if (found.has("google")) ordered.push("google");
  if (found.has("email")) ordered.push("email");
  return ordered;
}

function translateAuthError(error: AuthError | unknown): string {
  const rawMessage =
    error && typeof error === "object" && "message" in error
      ? String((error as { message?: unknown }).message ?? "")
      : "";
  const rawCode =
    error && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";

  const normalized = `${rawCode} ${rawMessage}`.toLowerCase();

  if (
    normalized.includes("invalid login credentials") ||
    normalized.includes("invalid_credentials")
  ) {
    return "E-mail ou senha incorretos. Confira seus dados e tente novamente.";
  }

  if (
    normalized.includes("email not confirmed") ||
    normalized.includes("email_not_confirmed")
  ) {
    return "Confirme seu e-mail pelo link enviado para sua caixa de entrada antes de entrar.";
  }

  if (
    normalized.includes("user already registered") ||
    normalized.includes("user_already_exists") ||
    normalized.includes("already been registered")
  ) {
    return "Este e-mail já está cadastrado. Entre na sua conta para continuar.";
  }

  if (
    normalized.includes("same_password") ||
    normalized.includes("different from the old password") ||
    normalized.includes("should be different from")
  ) {
    return "A nova senha precisa ser diferente da senha atual.";
  }

  if (
    normalized.includes("reauthentication") ||
    normalized.includes("session_not_found") ||
    normalized.includes("auth session missing")
  ) {
    return "Por segurança, saia e entre novamente na sua conta para confirmar esta alteração.";
  }

  if (
    normalized.includes("password is too long") ||
    normalized.includes("72")
  ) {
    return "A senha excede o limite máximo de 72 caracteres.";
  }

  if (
    normalized.includes("password should be at least") ||
    normalized.includes("weak_password") ||
    normalized.includes("password is too short")
  ) {
    return PASSWORD_POLICY_ERROR;
  }

  if (
    normalized.includes("unable to validate email") ||
    normalized.includes("invalid_email") ||
    normalized.includes("invalid format")
  ) {
    return "Informe um endereço de e-mail válido.";
  }

  if (
    normalized.includes("rate limit") ||
    normalized.includes("over_request_rate_limit") ||
    normalized.includes("over_email_send_rate_limit") ||
    normalized.includes("for security purposes")
  ) {
    return "Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.";
  }

  if (normalized.includes("signup is disabled")) {
    return "O cadastro de novas contas está temporariamente desativado.";
  }

  if (
    normalized.includes("provider is not enabled") ||
    normalized.includes("unsupported provider")
  ) {
    return "O login com Google não está disponível no momento. Tente com e-mail e senha.";
  }

  if (
    normalized.includes("failed to fetch") ||
    normalized.includes("networkerror") ||
    normalized.includes("network request failed")
  ) {
    return "Sem conexão com o servidor. Verifique sua internet e tente novamente.";
  }

  return "Não foi possível concluir a autenticação. Tente novamente em instantes.";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(
    isSupabaseConfigured
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return;
    }

    let cancelled = false;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (cancelled) return;
        setSession(data.session ?? null);
        setIsAuthLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setSession(null);
        setIsAuthLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (cancelled) return;
      setSession(nextSession ?? null);
      setIsAuthLoading(false);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        ok: false,
        error: "Autenticação em nuvem não configurada neste ambiente.",
      };
    }

    try {
      const redirectTo =
        typeof window !== "undefined" ? window.location.origin : undefined;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
        },
      });

      if (error) {
        return { ok: false, error: translateAuthError(error) };
      }

      return { ok: true };
    } catch (err) {
      return { ok: false, error: translateAuthError(err) };
    }
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!isSupabaseConfigured || !supabase) {
        return {
          ok: false,
          error: "Autenticação em nuvem não configurada neste ambiente.",
        };
      }

      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail || !normalizedEmail.includes("@")) {
        return { ok: false, error: "Informe um endereço de e-mail válido." };
      }
      if (!password) {
        return { ok: false, error: "Informe sua senha para continuar." };
      }

      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });

        if (error) {
          return { ok: false, error: translateAuthError(error) };
        }

        return { ok: true };
      } catch (err) {
        return { ok: false, error: translateAuthError(err) };
      }
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!isSupabaseConfigured || !supabase) {
        return {
          ok: false,
          error: "Autenticação em nuvem não configurada neste ambiente.",
        };
      }

      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail || !normalizedEmail.includes("@")) {
        return { ok: false, error: "Informe um endereço de e-mail válido." };
      }
      if (!evaluatePasswordStrength(password).isStrong) {
        return {
          ok: false,
          error: PASSWORD_POLICY_ERROR,
        };
      }

      try {
        const emailRedirectTo =
          typeof window !== "undefined" ? window.location.origin : undefined;

        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo,
            data: {
              terms_accepted_at: new Date().toISOString(),
              terms_version: LEGAL_LAST_UPDATED,
            },
          },
        });

        if (error) {
          return { ok: false, error: translateAuthError(error) };
        }

        if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          return {
            ok: true,
            info: NEUTRAL_SIGNUP_CONFIRM_INFO,
          };
        }

        if (!data.session) {
          return {
            ok: true,
            info: NEUTRAL_SIGNUP_CONFIRM_INFO,
          };
        }

        return { ok: true };
      } catch (err) {
        return { ok: false, error: translateAuthError(err) };
      }
    },
    []
  );

  const user = session?.user ?? null;
  const currentSessionUserId = user?.id ?? null;
  const authDisplayName = useMemo(() => extractDisplayName(user), [user]);
  const authEmail = user?.email ?? null;
  const authAvatarUrl = useMemo(() => extractAvatarUrl(user), [user]);
  const authProviders = useMemo(() => extractAuthProviders(user), [user]);

  const updateDisplayName = useCallback(
    async (fullName: string): Promise<AuthActionResult> => {
      if (!isSupabaseConfigured || !supabase || !currentSessionUserId) {
        return {
          ok: false,
          error: "Entre na sua conta para atualizar seu nome na nuvem.",
        };
      }

      const trimmed = sanitizeDisplayName(fullName);
      if (trimmed.length < 1 || trimmed.length > 80) {
        return {
          ok: false,
          error: "Informe um nome de exibição entre 1 e 80 caracteres.",
        };
      }

      try {
        const { data, error } = await supabase.auth.updateUser({
          data: { full_name: trimmed },
        });

        if (error) {
          return { ok: false, error: translateAuthError(error) };
        }

        if (data.user) {
          setSession((prev) =>
            prev ? { ...prev, user: data.user } : prev
          );
        }

        return {
          ok: true,
          info: "Nome de exibição atualizado com sucesso.",
        };
      } catch (err) {
        return { ok: false, error: translateAuthError(err) };
      }
    },
    [currentSessionUserId]
  );

  const updatePassword = useCallback(
    async (
      newPassword: string,
      currentPassword?: string
    ): Promise<AuthActionResult> => {
      if (!isSupabaseConfigured || !supabase || !currentSessionUserId) {
        return {
          ok: false,
          error: "Entre na sua conta para atualizar sua senha.",
        };
      }

      const evaluation = evaluatePasswordStrength(newPassword);
      if (!evaluation.withinMaxBytes) {
        return {
          ok: false,
          error: "A senha excede o limite máximo de 72 bytes.",
        };
      }
      if (!evaluation.hasNoControlChars) {
        return {
          ok: false,
          error: "Remova caracteres de controle inválidos da senha.",
        };
      }
      if (!evaluation.isStrong) {
        return { ok: false, error: PASSWORD_POLICY_ERROR };
      }

      if (authProviders.includes("email") && authEmail) {
        if (!currentPassword) {
          return {
            ok: false,
            error: "Informe sua senha atual para confirmar.",
          };
        }

        try {
          const { error: verifyError } = await supabase.auth.signInWithPassword(
            {
              email: authEmail,
              password: currentPassword,
            }
          );

          if (verifyError) {
            const rawMsg = (verifyError.message ?? "").toLowerCase();
            if (
              rawMsg.includes("failed to fetch") ||
              rawMsg.includes("network")
            ) {
              return { ok: false, error: translateAuthError(verifyError) };
            }
            return { ok: false, error: "Senha atual incorreta." };
          }
        } catch (err) {
          return { ok: false, error: translateAuthError(err) };
        }
      }

      try {
        const { data, error } = await supabase.auth.updateUser({
          password: newPassword,
        });

        if (error) {
          return { ok: false, error: translateAuthError(error) };
        }

        if (data.user) {
          setSession((prev) =>
            prev ? { ...prev, user: data.user } : prev
          );
        }

        try {
          await supabase.auth.signOut({ scope: "others" });
        } catch {
          // Best-effort revocation of other active sessions
        }

        return {
          ok: true,
          info: "Senha atualizada com sucesso.",
        };
      } catch (err) {
        return { ok: false, error: translateAuthError(err) };
      }
    },
    [authEmail, authProviders, currentSessionUserId]
  );

  const deleteAccount = useCallback(async (): Promise<DeleteAccountResult> => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        ok: false,
        error: "Exclusão de conta na nuvem indisponível no modo local.",
      };
    }

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const activeSession = sessionData.session;
      const accessToken = activeSession?.access_token;
      const activeUserId = activeSession?.user?.id ?? currentSessionUserId;

      if (!accessToken || !activeUserId) {
        return {
          ok: false,
          error: "Sessão expirada. Entre novamente antes de excluir a conta.",
        };
      }

      const response = await fetch("/api/account/delete", {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      const payload: unknown = await response.json().catch(() => null);
      const data =
        payload && typeof payload === "object"
          ? (payload as Record<string, unknown>)
          : {};

      if (!response.ok || data.ok !== true) {
        const errorMsg =
          typeof data.error === "string" && data.error.trim().length > 0
            ? data.error
            : "Não foi possível excluir sua conta no momento. Tente novamente.";
        return { ok: false, error: errorMsg };
      }

      clearStateForKey(getUserStorageKey(activeUserId));
      clearStateForKey(DEFAULT_STORAGE_KEY);
      await unsubscribeBrowserPush().catch(() => {});

      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore network sign-out error after account deletion
      }
      setSession(null);

      const deletedAuthUser = data.deletedAuthUser === true;
      const requiresServiceRoleKey = data.requiresServiceRoleKey === true;
      const info =
        typeof data.message === "string"
          ? data.message
          : "Sua conta e todos os seus dados foram excluídos permanentemente.";

      return {
        ok: true,
        deletedAuthUser,
        requiresServiceRoleKey,
        info,
      };
    } catch {
      return {
        ok: false,
        error: "Erro de conexão ao excluir a conta. Verifique sua internet.",
      };
    }
  }, [currentSessionUserId]);

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    const currentUserId = currentSessionUserId;
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      await cleanupDevicePushSubscription(sessionData.session?.access_token);
    } catch {
      await cleanupDevicePushSubscription();
    }
    if (currentUserId) {
      clearStateForKey(getUserStorageKey(currentUserId));
    }
    try {
      await supabase.auth.signOut();
    } catch {
      // Clear local session state even if network sign-out fails
    }
    setSession(null);
  }, [currentSessionUserId]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      isAuthLoading,
      isSupabaseEnabled: isSupabaseConfigured,
      authDisplayName,
      authEmail,
      authAvatarUrl,
      authProviders,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      updateDisplayName,
      updatePassword,
      deleteAccount,
      signOut,
    }),
    [
      user,
      session,
      isAuthLoading,
      authDisplayName,
      authEmail,
      authAvatarUrl,
      authProviders,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      updateDisplayName,
      updatePassword,
      deleteAccount,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }
  return ctx;
}
