"use client";

import React from "react";
import { SlidersHorizontal } from "lucide-react";
import { useCookieConsent } from "@/context/CookieConsentContext";

export function ManageCookiesButton() {
  const { openPreferences, hasAnalyticsConsent } = useCookieConsent();

  return (
    <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-1">
        <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
          Gerenciar preferências de cookies
        </p>
        <p className="text-xs text-[var(--text-secondary)]">
          Estado atual:{" "}
          <span className="font-semibold text-[var(--text-primary)]">
            {hasAnalyticsConsent
              ? "Essenciais e métricas opcionais permitidos"
              : "Apenas cookies essenciais ativos"}
          </span>
        </p>
      </div>

      <button
        type="button"
        onClick={openPreferences}
        className="inline-flex items-center justify-center gap-2 rounded-full border border-black/10 bg-[#B8FF00] hover:bg-[#c5ff29] px-4 py-2 font-display text-xs font-semibold text-[#09090B] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        <span>Abrir preferências</span>
      </button>
    </div>
  );
}
