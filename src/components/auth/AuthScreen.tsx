"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  Sun,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { evaluatePasswordStrength } from "@/lib/password-policy";
import {
  formatBrazilWhatsappMask,
  isValidBrazilWhatsapp,
  WHATSAPP_INVALID_ERROR,
  WHATSAPP_LGPD_NOTICE,
} from "@/lib/whatsapp";
import { trackEvent } from "@/lib/analytics/events";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { GlassCard } from "@/components/ui/GlassCard";
import { PasswordStrengthMeter } from "@/components/ui/PasswordStrengthMeter";

type AuthMode = "login" | "signup";

interface AuthScreenProps {
  initialMode?: AuthMode;
  onBackToLanding?: () => void;
}

function GoogleGlyph() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AuthScreen({
  initialMode = "login",
  onBackToLanding,
}: AuthScreenProps) {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [whatsappTouched, setWhatsappTouched] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [isEmailSubmitting, setIsEmailSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const isBusy = isEmailSubmitting || isGoogleSubmitting;
  const strength = evaluatePasswordStrength(password);
  const whatsappValid = isValidBrazilWhatsapp(whatsapp);
  const showWhatsappError =
    mode === "signup" &&
    whatsappTouched &&
    whatsapp.trim().length > 0 &&
    !whatsappValid;
  const passwordsMismatch =
    mode === "signup" &&
    confirmPassword.length > 0 &&
    confirmPassword !== password;

  const canSubmitEmail =
    mode === "login"
      ? !isBusy && email.trim().length > 0 && password.length > 0
      : !isBusy &&
        email.trim().length > 0 &&
        whatsappValid &&
        strength.isStrong &&
        confirmPassword === password &&
        acceptedTerms;

  const handleModeSwitch = (nextMode: AuthMode) => {
    if (nextMode === mode || isBusy) return;
    setMode(nextMode);
    setPassword("");
    setShowPassword(false);
    setConfirmPassword("");
    setShowConfirmPassword(false);
    setWhatsapp("");
    setWhatsappTouched(false);
    setAcceptedTerms(false);
    setErrorMessage(null);
    setInfoMessage(null);
  };

  const handleGoogleSignIn = async () => {
    if (isBusy) return;
    setErrorMessage(null);
    setInfoMessage(null);
    setIsGoogleSubmitting(true);

    if (mode === "signup") {
      trackEvent("signup_started", { method: "google" });
    }

    const result = await signInWithGoogle({ isSignup: mode === "signup" });
    if (!result.ok) {
      setErrorMessage(
        result.error ?? "Não foi possível iniciar o login com Google."
      );
      setIsGoogleSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (mode === "signup") {
      setWhatsappTouched(true);
    }
    if (!canSubmitEmail) return;

    setErrorMessage(null);
    setInfoMessage(null);
    setIsEmailSubmitting(true);

    if (mode === "signup") {
      trackEvent("signup_started", { method: "email" });
    }

    const result =
      mode === "login"
        ? await signInWithEmail(email, password)
        : await signUpWithEmail(email, password, whatsapp);

    setIsEmailSubmitting(false);

    if (!result.ok) {
      setErrorMessage(
        result.error ?? "Não foi possível autenticar. Tente novamente."
      );
      return;
    }

    if (result.info) {
      setInfoMessage(result.info);
      setPassword("");
      setConfirmPassword("");
    }
  };

  return (
    <main className="relative z-10 min-h-dvh flex flex-col items-center justify-center px-4 pt-20 pb-12 sm:py-12">
      {/* Discreet top-left back to landing button */}
      {onBackToLanding && (
        <div className="fixed top-4 left-4 sm:top-6 sm:left-6 z-20">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass)] backdrop-blur-xl px-3.5 text-xs font-display font-semibold text-[var(--text-secondary)] shadow-sm transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Voltar para início</span>
          </button>
        </div>
      )}

      {/* Discreet top-right theme toggle */}
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Alternar modo claro e escuro"
          title={
            theme === "dark"
              ? "Mudar para modo claro"
              : "Mudar para modo escuro"
          }
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass)] backdrop-blur-xl text-[var(--text-secondary)] shadow-sm transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[420px]"
      >
        <GlassCard
          interactive={false}
          padding="none"
          className="w-full p-6 sm:p-8"
        >
          {/* Brand & Headline */}
          <div className="flex flex-col items-center text-center">
            <BrandLogo />
            <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {mode === "login"
                ? "Acesse seu espaço"
                : "Crie sua conta pessoal"}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Entre na sua conta para sincronizar seus hábitos, agenda e metas
              em todos os dispositivos.
            </p>
          </div>

          {/* Google OAuth Button */}
          <div className="mt-6">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isBusy}
              className="w-full flex items-center justify-center gap-3 rounded-xl border border-slate-200/90 dark:border-white/[0.14] bg-white hover:bg-slate-50 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] px-4 py-2.5 text-sm font-semibold text-slate-900 dark:text-[#F4F4F5] shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:shadow-none transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isGoogleSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--text-secondary)]" />
                  <span>Conectando ao Google...</span>
                </>
              ) : (
                <>
                  <GoogleGlyph />
                  <span>Continuar com Google</span>
                </>
              )}
            </button>
            <p className="mt-2.5 text-center text-[11px] leading-relaxed text-[var(--text-muted)]">
              Ao continuar com o Google, você concorda com os{" "}
              <Link
                href="/termos"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Termos de Uso
              </Link>{" "}
              e a{" "}
              <Link
                href="/privacidade"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Política de Privacidade
              </Link>
              .
            </p>
          </div>

          {/* Discreet Divider */}
          <div className="my-5 flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-[var(--border-glass)]" />
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              ou continue com e-mail
            </span>
            <span className="h-px flex-1 bg-[var(--border-glass)]" />
          </div>

          {/* Segmented Mode Toggle */}
          <div
            role="tablist"
            aria-label="Modo de autenticação"
            className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-1"
          >
            {(
              [
                { id: "login", label: "Entrar" },
                { id: "signup", label: "Criar conta" },
              ] as const
            ).map((tab) => {
              const isSelected = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  disabled={isBusy}
                  onClick={() => handleModeSwitch(tab.id)}
                  className={`relative rounded-lg px-3 py-2 text-xs font-display font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    isSelected
                      ? "text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="authModePill"
                      transition={{
                        type: "spring",
                        stiffness: 460,
                        damping: 34,
                      }}
                      className="absolute inset-0 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-glass-strong)] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Email / Password Form */}
          <form onSubmit={handleEmailSubmit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                E-mail
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                disabled={isBusy}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm placeholder:text-[var(--text-secondary)] disabled:opacity-60"
              />
            </div>

            {mode === "signup" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-whatsapp"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  WhatsApp (com DDD)
                </label>
                <input
                  id="auth-whatsapp"
                  name="whatsapp"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  disabled={isBusy}
                  value={whatsapp}
                  onChange={(e) =>
                    setWhatsapp(formatBrazilWhatsappMask(e.target.value))
                  }
                  onBlur={() => setWhatsappTouched(true)}
                  placeholder="(61) 99999-8888"
                  className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm tabular-nums placeholder:text-[var(--text-secondary)] disabled:opacity-60"
                />
                {showWhatsappError && (
                  <p
                    role="alert"
                    className="text-xs font-medium text-red-600 dark:text-red-400"
                  >
                    {WHATSAPP_INVALID_ERROR}
                  </p>
                )}
                <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                  {WHATSAPP_LGPD_NOTICE}
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Senha
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  minLength={mode === "signup" ? 8 : undefined}
                  maxLength={mode === "signup" ? 72 : undefined}
                  aria-describedby={
                    mode === "signup" ? "signup-password-meter" : undefined
                  }
                  required
                  disabled={isBusy}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === "login" ? "Sua senha" : "Mínimo de 8 caracteres"
                  }
                  className="cl-input w-full rounded-xl pl-3.5 pr-10 py-2.5 text-sm placeholder:text-[var(--text-secondary)] disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  aria-pressed={showPassword}
                  disabled={isBusy}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-60"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {mode === "signup" && (
              <>
                <PasswordStrengthMeter
                  id="signup-password-meter"
                  password={password}
                />

                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Confirmar senha
                  </label>
                  <div className="relative">
                    <input
                      id="auth-confirm-password"
                      name="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={72}
                      required
                      disabled={isBusy}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita sua senha"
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
                      disabled={isBusy}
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

                {/* Required LGPD / Terms Acceptance Checkbox */}
                <label
                  htmlFor="auth-accept-terms"
                  className="flex items-start gap-2.5 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3 cursor-pointer"
                >
                  <input
                    id="auth-accept-terms"
                    type="checkbox"
                    required
                    disabled={isBusy}
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--border-strong)] accent-[#B8FF00] cursor-pointer"
                  />
                  <span className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    Li e concordo com os{" "}
                    <Link
                      href="/termos"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium underline underline-offset-2 text-[var(--text-primary)] hover:text-[var(--accent-lime-text)]"
                    >
                      Termos de Uso
                    </Link>{" "}
                    e a{" "}
                    <Link
                      href="/privacidade"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium underline underline-offset-2 text-[var(--text-primary)] hover:text-[var(--accent-lime-text)]"
                    >
                      Política de Privacidade
                    </Link>
                    .
                  </span>
                </label>
              </>
            )}

            {/* Feedback Banners */}
            <AnimatePresence mode="wait">
              {errorMessage && (
                <motion.div
                  key="auth-error"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </motion.div>
              )}

              {!errorMessage && infoMessage && (
                <motion.div
                  key="auth-info"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-800 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{infoMessage}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Primary Neon Lime Submit Button */}
            <button
              type="submit"
              disabled={!canSubmitEmail}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#B8FF00] hover:bg-[#c5ff29] active:scale-[0.99] px-4 py-3 font-display text-sm font-semibold text-[#09090B] lime-glow transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isEmailSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#09090B]" />
                  <span>
                    {mode === "login" ? "Entrando..." : "Criando conta..."}
                  </span>
                </>
              ) : (
                <span>{mode === "login" ? "Entrar" : "Criar conta"}</span>
              )}
            </button>
          </form>
        </GlassCard>

        <p className="mt-4 text-center text-[11px] text-[var(--text-muted)]">
          Seus dados ficam protegidos e sincronizados automaticamente na nuvem.
        </p>
      </motion.div>
    </main>
  );
}
