"use client";

import React, { useState } from "react";
import { AlertCircle, Loader2, MessageCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  formatBrazilWhatsappMask,
  isValidBrazilWhatsapp,
  WHATSAPP_INVALID_ERROR,
  WHATSAPP_LGPD_NOTICE,
} from "@/lib/whatsapp";
import { GlassModal } from "@/components/ui/GlassModal";

interface WhatsAppOnboardingModalProps {
  open: boolean;
  onClose: () => void;
}

function WhatsAppOnboardingContent({ onClose }: { onClose: () => void }) {
  const { saveUserWhatsapp } = useAuth();
  const [whatsapp, setWhatsapp] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const isValid = isValidBrazilWhatsapp(whatsapp);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSaving) return;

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
      return;
    }

    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-start gap-3 rounded-2xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-3.5 py-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#B8FF00] text-[#09090B]">
          <MessageCircle className="h-4 w-4" />
        </span>
        <p className="text-xs leading-relaxed text-[var(--text-primary)]">
          Informe seu WhatsApp para suporte rápido e novidades do Creative Life.
        </p>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="onboarding-whatsapp"
          className="block text-xs font-medium text-[var(--text-secondary)]"
        >
          WhatsApp (com DDD)
        </label>
        <input
          id="onboarding-whatsapp"
          name="whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          autoFocus
          required
          disabled={isSaving}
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

      <div className="pt-2 border-t border-[var(--border-glass)] flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={isSaving}
          onClick={onClose}
          className="rounded-full px-3.5 py-2 font-display text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
        >
          Agora não
        </button>

        <button
          type="submit"
          disabled={isSaving || !isValid}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B8FF00] hover:bg-[#c5ff29] px-5 py-2.5 font-display text-xs font-bold text-[#09090B] lime-glow transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSaving ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#09090B]" />
              <span>Salvando...</span>
            </>
          ) : (
            <span>Salvar WhatsApp</span>
          )}
        </button>
      </div>
    </form>
  );
}

export function WhatsAppOnboardingModal({
  open,
  onClose,
}: WhatsAppOnboardingModalProps) {
  return (
    <GlassModal
      open={open}
      onClose={onClose}
      title="Complete seu cadastro"
      description="Etapa rápida para manter seu contato atualizado no Creative Life."
      maxWidthClass="max-w-md"
    >
      {open && <WhatsAppOnboardingContent onClose={onClose} />}
    </GlassModal>
  );
}
