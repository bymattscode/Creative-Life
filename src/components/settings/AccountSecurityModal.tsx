"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import {
  evaluatePasswordStrength,
  sanitizeDisplayName,
} from "@/lib/password-policy";
import { GlassModal } from "@/components/ui/GlassModal";
import { PasswordStrengthMeter } from "@/components/ui/PasswordStrengthMeter";

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return "CR";
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getProviderLabel(providers: string[], isSignedIn: boolean): string {
  if (!isSignedIn) return "Modo local";
  const hasGoogle = providers.includes("google");
  const hasEmail = providers.includes("email");
  if (hasGoogle && hasEmail) return "Google + E-mail";
  if (hasGoogle) return "Google";
  if (hasEmail) return "E-mail";
  return "Conta conectada";
}

function AccountSecurityModalContent() {
  const {
    user,
    isSupabaseEnabled,
    authDisplayName,
    authEmail,
    authAvatarUrl,
    authProviders,
    updateDisplayName,
    updatePassword,
  } = useAuth();
  const { state, todayKey, updateProfile } = useCreativeLife();

  const trimmedProfile = state.profile.name.trim();
  const isDefaultPlaceholder =
    trimmedProfile === "Creativo" || trimmedProfile === "Criador";
  const initialName =
    (trimmedProfile && !isDefaultPlaceholder
      ? trimmedProfile
      : authDisplayName) ||
    trimmedProfile ||
    "";

  const [displayName, setDisplayName] = useState(initialName);
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [exportDone, setExportDone] = useState(false);

  const isCloudSignedIn = Boolean(isSupabaseEnabled && user);
  const providerLabel = getProviderLabel(authProviders, isCloudSignedIn);
  const requiresCurrentPassword =
    isCloudSignedIn && authProviders.includes("email");
  const isGoogleOnly =
    isCloudSignedIn &&
    authProviders.includes("google") &&
    !authProviders.includes("email");

  const resolvedName = displayName.trim() || initialName || "Creativo";
  const initials = getInitials(resolvedName);
  const showAvatarPhoto =
    Boolean(authAvatarUrl) && failedAvatarUrl !== authAvatarUrl;

  const strength = evaluatePasswordStrength(newPassword);
  const passwordsMismatch =
    confirmPassword.length > 0 && confirmPassword !== newPassword;
  const canUpdatePassword =
    isCloudSignedIn &&
    (!requiresCurrentPassword || currentPassword.length > 0) &&
    strength.isStrong &&
    confirmPassword === newPassword &&
    !isSavingPassword;

  const handleSaveName = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const clean = sanitizeDisplayName(displayName);
    if (!clean) {
      setNameFeedback({
        type: "error",
        text: "Informe um nome de exibição válido.",
      });
      return;
    }

    setNameFeedback(null);
    setIsSavingName(true);

    if (isCloudSignedIn) {
      const result = await updateDisplayName(clean);
      setIsSavingName(false);
      if (!result.ok) {
        setNameFeedback({
          type: "error",
          text:
            result.error ??
            "Não foi possível sincronizar o nome de exibição na nuvem.",
        });
        return;
      }
      setDisplayName(clean);
      updateProfile({ name: clean });
      setNameFeedback({
        type: "success",
        text: result.info ?? "Nome de exibição atualizado com sucesso.",
      });
      return;
    }

    setDisplayName(clean);
    updateProfile({ name: clean });
    setIsSavingName(false);
    setNameFeedback({
      type: "success",
      text: "Nome de exibição atualizado localmente.",
    });
  };

  const handleUpdatePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canUpdatePassword) return;

    setPasswordFeedback(null);
    setIsSavingPassword(true);

    const result = await updatePassword(
      newPassword,
      requiresCurrentPassword ? currentPassword : undefined
    );
    setIsSavingPassword(false);

    if (!result.ok) {
      setPasswordFeedback({
        type: "error",
        text:
          result.error ?? "Não foi possível atualizar sua senha no momento.",
      });
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setPasswordFeedback({
      type: "success",
      text: result.info ?? "Senha atualizada com sucesso.",
    });
  };

  const handleExportJson = () => {
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `creative-life-backup-${todayKey}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    setExportDone(true);
    window.setTimeout(() => setExportDone(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Account Details */}
      <section className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          <UserCheck className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
          <span>Dados da conta</span>
        </div>

        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] font-display text-sm font-bold text-[var(--text-primary)]">
            {showAvatarPhoto && authAvatarUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={authAvatarUrl}
                alt={resolvedName}
                referrerPolicy="no-referrer"
                onError={() => setFailedAvatarUrl(authAvatarUrl)}
                className="h-full w-full rounded-full object-cover"
              />
            ) : (
              initials
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
              {resolvedName}
            </p>
            <p className="text-xs text-[var(--text-secondary)] truncate">
              {authEmail ?? "Conta local"}
            </p>
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-purple-text)]">
              <ShieldCheck className="h-3 w-3" />
              {providerLabel}
            </span>
          </div>
        </div>

        <form onSubmit={handleSaveName} className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <label
              htmlFor="account-display-name"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Nome de exibição
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="account-display-name"
                type="text"
                autoComplete="name"
                maxLength={80}
                required
                disabled={isSavingName}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Como você prefere ser chamado"
                className="cl-input flex-1 rounded-xl px-3.5 py-2.5 text-sm placeholder:text-[var(--text-secondary)] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isSavingName || displayName.trim().length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-glass-strong)] hover:bg-[var(--surface-hover)] px-4 py-2.5 font-display text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {isSavingName ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Salvando...</span>
                  </>
                ) : (
                  <span>Salvar nome</span>
                )}
              </button>
            </div>
          </div>

          {nameFeedback && (
            <div
              role={nameFeedback.type === "error" ? "alert" : "status"}
              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                nameFeedback.type === "error"
                  ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                  : "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
              }`}
            >
              {nameFeedback.type === "error" ? (
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              )}
              <span>{nameFeedback.text}</span>
            </div>
          )}
        </form>
      </section>

      {/* Section 2: Password Management */}
      <section className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          <KeyRound className="h-3.5 w-3.5 text-[var(--accent-purple-text)]" />
          <span>{isGoogleOnly ? "Definir senha" : "Alterar senha"}</span>
        </div>

        {!isCloudSignedIn ? (
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Você está usando o Creative Life no modo local offline. Conecte uma
            conta na nuvem para gerenciar senha e sincronização entre
            dispositivos.
          </p>
        ) : (
          <form onSubmit={handleUpdatePassword} className="space-y-3.5">
            {isGoogleOnly && (
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Sua conta usa login com Google. Você pode definir uma senha
                forte abaixo para também entrar com seu e-mail.
              </p>
            )}

            {requiresCurrentPassword && (
              <div className="space-y-1.5">
                <label
                  htmlFor="account-current-password"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Senha atual
                </label>
                <div className="relative">
                  <input
                    id="account-current-password"
                    type={showCurrentPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    disabled={isSavingPassword}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Digite sua senha atual"
                    className="cl-input w-full rounded-xl pl-3.5 pr-10 py-2.5 text-sm placeholder:text-[var(--text-secondary)] disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword((prev) => !prev)}
                    aria-label={
                      showCurrentPassword
                        ? "Ocultar senha atual"
                        : "Mostrar senha atual"
                    }
                    aria-pressed={showCurrentPassword}
                    disabled={isSavingPassword}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
                  >
                    {showCurrentPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="account-new-password"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Nova senha
              </label>
              <div className="relative">
                <input
                  id="account-new-password"
                  type={showNewPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  aria-describedby="account-password-meter"
                  required
                  disabled={isSavingPassword}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Crie uma senha forte"
                  className="cl-input w-full rounded-xl pl-3.5 pr-10 py-2.5 text-sm placeholder:text-[var(--text-secondary)] disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={
                    showNewPassword ? "Ocultar nova senha" : "Mostrar nova senha"
                  }
                  aria-pressed={showNewPassword}
                  disabled={isSavingPassword}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
                >
                  {showNewPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <PasswordStrengthMeter
              id="account-password-meter"
              password={newPassword}
            />

            <div className="space-y-1.5">
              <label
                htmlFor="account-confirm-password"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Confirmar nova senha
              </label>
              <div className="relative">
                <input
                  id="account-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                  disabled={isSavingPassword}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a nova senha"
                  className="cl-input w-full rounded-xl pl-3.5 pr-10 py-2.5 text-sm placeholder:text-[var(--text-secondary)] disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword
                      ? "Ocultar confirmação de senha"
                      : "Mostrar confirmação de senha"
                  }
                  aria-pressed={showConfirmPassword}
                  disabled={isSavingPassword}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {passwordsMismatch && (
                <p
                  role="alert"
                  className="text-xs font-medium text-red-600 dark:text-red-400"
                >
                  As senhas não coincidem.
                </p>
              )}
            </div>

            {passwordFeedback && (
              <div
                role={passwordFeedback.type === "error" ? "alert" : "status"}
                className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                  passwordFeedback.type === "error"
                    ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                    : "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                }`}
              >
                {passwordFeedback.type === "error" ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                )}
                <span>{passwordFeedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!canUpdatePassword}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#B8FF00] hover:bg-[#c5ff29] active:scale-[0.99] px-5 py-2.5 font-display text-xs font-semibold text-[#09090B] lime-glow transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSavingPassword ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#09090B]" />
                  <span>Atualizando...</span>
                </>
              ) : (
                <span>Atualizar senha</span>
              )}
            </button>
          </form>
        )}
      </section>

      {/* Section 3: Data Backup */}
      <section className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <p className="font-display text-sm font-bold text-[var(--text-primary)]">
            Backup dos dados
          </p>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Baixe uma cópia completa das suas tarefas, hábitos, metas, leituras,
            notas e conteúdo em formato JSON.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-glass-strong)] hover:bg-[var(--surface-hover)] px-4 py-2.5 font-display text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          {exportDone ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>Backup baixado!</span>
            </>
          ) : (
            <>
              <Download className="h-4 w-4 text-[var(--accent-lime-text)]" />
              <span>Exportar meus dados (.json)</span>
            </>
          )}
        </button>
      </section>
    </div>
  );
}

export function AccountSecurityModal() {
  const { isAccountModalOpen, setIsAccountModalOpen } = useCreativeLife();

  return (
    <GlassModal
      open={isAccountModalOpen}
      onClose={() => setIsAccountModalOpen(false)}
      title="Minha conta e segurança"
      description="Gerencie seus dados de perfil, senha forte e cópia de segurança."
      maxWidthClass="max-w-xl"
    >
      {isAccountModalOpen && <AccountSecurityModalContent />}
    </GlassModal>
  );
}
