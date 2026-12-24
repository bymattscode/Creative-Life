"use client";

import React from "react";
import Image from "next/image";

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export function BrandLogo({ compact = false, className = "" }: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <Image
        src="/logo-icon.png"
        alt=""
        width={28}
        height={28}
        loading="eager"
        className="block h-7 w-7 shrink-0 object-contain translate-y-0"
      />
      {!compact && (
        <span className="font-display text-[15px] font-bold leading-none tracking-tight text-[var(--text-primary)] whitespace-nowrap">
          Creative{" "}
          <span className="text-[var(--accent-lime-text)]">Life</span>
        </span>
      )}
    </span>
  );
}
