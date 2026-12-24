"use client";

import React from "react";
import Image from "next/image";

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export function BrandLogo({ compact = false, className = "" }: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0B0C12] border border-black/[0.08] dark:border-white/[0.08]">
        <Image
          src="/logo-icon.png"
          alt=""
          width={20}
          height={20}
          priority
          className="h-5 w-5 object-contain"
        />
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
