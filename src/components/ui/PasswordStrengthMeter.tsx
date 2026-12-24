"use client";

import React from "react";
import { motion } from "framer-motion";
import { AlertCircle, Check } from "lucide-react";
import {
  evaluatePasswordStrength,
  type PasswordStrengthLevel,
} from "@/lib/password-policy";

interface PasswordStrengthMeterProps {
  password: string;
  id?: string;
  className?: string;
}

const LEVEL_STYLES: Record<
  PasswordStrengthLevel,
  { label: string; barClass: string; textClass: string }
> = {
  empty: {
    label: "Aguardando senha",
    barClass: "bg-[var(--surface-hover)]",
    textClass: "text-[var(--text-muted)]",
  },
  weak: {
    label: "Fraca",
    barClass: "bg-red-500",
    textClass: "text-red-600 dark:text-red-400",
  },
  medium: {
    label: "Média",
    barClass: "bg-amber-500",
    textClass: "text-amber-700 dark:text-amber-400",
  },
  strong: {
    label: "Forte",
    barClass: "bg-[var(--accent-lime-fill)]",
    textClass: "text-[var(--accent-lime-text)]",
  },
};

export function PasswordStrengthMeter({
  password,
  id,
  className = "",
}: PasswordStrengthMeterProps) {
  const evaluation = evaluatePasswordStrength(password);
  const style = LEVEL_STYLES[evaluation.level];

  return (
    <div
      id={id}
      className={`rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3 space-y-2.5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-[var(--text-secondary)]">
          Força da senha
        </span>
        <span
          aria-live="polite"
          className={`font-display font-semibold ${style.textClass}`}
        >
          {style.label}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Força da senha"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={evaluation.percent}
        className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]"
      >
        <motion.div
          initial={false}
          animate={{ width: `${evaluation.percent}%` }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className={`h-full rounded-full ${style.barClass}`}
        />
      </div>

      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5 pt-0.5">
        {evaluation.rules.map((rule) => (
          <li
            key={rule.id}
            className={`flex items-center gap-1.5 text-[11px] leading-snug transition-colors ${
              rule.met
                ? "text-emerald-700 dark:text-emerald-400 font-medium"
                : "text-[var(--text-secondary)]"
            }`}
          >
            {rule.met ? (
              <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                <Check className="h-2.5 w-2.5 stroke-[3]" />
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="flex h-3.5 w-3.5 shrink-0 items-center justify-center"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-muted)]" />
              </span>
            )}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>

      {!evaluation.withinMaxBytes && (
        <p
          role="alert"
          className="flex items-center gap-1.5 text-[11px] font-medium text-red-600 dark:text-red-400"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>Máximo de 72 bytes atingido.</span>
        </p>
      )}

      {!evaluation.hasNoControlChars && (
        <p
          role="alert"
          className="flex items-center gap-1.5 text-[11px] font-medium text-red-600 dark:text-red-400"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>Remova caracteres de controle inválidos.</span>
        </p>
      )}
    </div>
  );
}
