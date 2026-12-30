"use client";

import React, { useState } from "react";
import { AlertCircle, Loader2, LogOut, MessageCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  formatBrazilWhatsappMask,
  isValidBrazilWhatsapp,
  WHATSAPP_INVALID_ERROR,
  WHATSAPP_LGPD_NOTICE,
} from "@/lib/whatsapp";
import { GlassModal } from "@/components/ui/GlassModal";

interface WhatsappRequiredModalProps {
  open: boolean;
}

const WHATSAPP_FORM_ID = "whatsapp-required-form";

export function WhatsappRequiredModal({ open }: WhatsappRequiredModalProps) {
  const { saveUserWhatsapp, signOut } = useAuth();
  const [whatsapp, setWhatsapp] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const isValid = isValidBrazilWhatsapp(whatsapp);
  const isBusy = isSaving || isSigningOut;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isBusy) return;

    if (!isValid) {
      setErrorMessage(WHATSAPP_INVALID_ERROR);
      return;
    }

    setErrorMessage(null);
    setIsSaving(true);

    const result = await saveUserWhatsapp(whatsapp, "first_access_modal");
    setIsSaving(false);

    if (!result.ok) {
      setErrorMessage(
        result.error ?? "Não foi possível salvar seu WhatsApp agora."
      );
    }
  };

  const handleSignOut = async () => {
    if (isBusy) return;
    setIsSigningOut(true);
    try {
      await signOut();
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <GlassModal
      open={open}
      onClose={() => {}}
      dismissible={false}
      title="Falta só um passo"
      description="Confirme seu WhatsApp para liberar o acesso completo ao Creative Life."
      maxWidthClass="max-w-md"
      footer={
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3.5 py-2 font-display text-xs font-medium text-[var(--text-primary)] hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{isSigningOut ? "Saindo..." : "Sair da conta"}</span>
          </button>

          <button
            type="submit"
            form={WHATSAPP_FORM_ID}
            disabled={isBusy || !isValid}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-5 py-2 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#09090B]" />
                <span>Salvando...</span>
              </>
            ) : (
              <span>Salvar e continuar</span>
            )}
          </button>
        </div>
      }
    >
      {open && (
        <form
          id={WHATSAPP_FORM_ID}
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <div className="flex items-start gap-3 rounded-2xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-3.5 py-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#B8FF00] text-[#09090B]">
              <MessageCircle className="h-4 w-4" />
            </span>
            <p className="text-xs leading-relaxed text-[var(--text-primary)]">
              Falta só um passo: informe seu WhatsApp para liberar seu painel,
              receber suporte rápido e avisos do Creative Life.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="required-whatsapp"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              WhatsApp (com DDD)
            </label>
            <input
              id="required-whatsapp"
              name="whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              autoFocus
              required
              disabled={isBusy}
              value={whatsapp}
              onChange={(e) => {
                setWhatsapp(formatBrazilWhatsappMask(e.target.value));
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="(61) 99999-8888"
              className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm tabular-nums placeholder:text-[var(--text-secondary)] disabled:opacity-60"
            />
            <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
              {WHATSAPP_LGPD_NOTICE}
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}
        </form>
      )}
    </GlassModal>
  );
}
