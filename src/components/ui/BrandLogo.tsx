"use client";

import React from "react";

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export function BrandLogo({ compact = false, className = "" }: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0B0C12] border border-black/[0.08] dark:border-white/[0.08]">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="12"
            r="9.25"
            stroke="rgba(167,139,250,0.4)"
            strokeWidth="1.5"
          />
          <path
            d="M16.2 7.8C15.1 6.7 13.6 6 12 6C8.69 6 6 8.69 6 12C6 15.31 8.69 18 12 18C13.6 18 15.1 17.3 16.2 16.2"
            stroke="#B8FF00"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="16.5" cy="12" r="1.9" fill="#B8FF00" />
        </svg>
      </span>
      {!compact && (
        <span className="font-display text-[15px] font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
          Creative{" "}
          <span className="text-[var(--accent-lime-text)]">Life</span>
        </span>
      )}
    </span>
  );
}
