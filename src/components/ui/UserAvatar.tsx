"use client";

import React, { useState } from "react";
import { sanitizePublicAvatarUrl } from "@/lib/collaboration/types";

export type UserAvatarSize = "2xs" | "xs" | "sm" | "nav" | "md" | "lg";

const SIZE_CLASSES: Record<UserAvatarSize, string> = {
  "2xs": "h-4 w-4 text-[8px]",
  xs: "h-5 w-5 text-[9px]",
  sm: "h-7 w-7 text-[10px]",
  nav: "h-8 w-8 text-[11px]",
  md: "h-9 w-9 text-xs",
  lg: "h-11 w-11 text-sm",
};

export function getUserAvatarInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return "CL";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: UserAvatarSize;
  className?: string;
}

export function UserAvatar({
  name,
  avatarUrl,
  size = "sm",
  className = "",
}: UserAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const sizeClass = SIZE_CLASSES[size];
  const validUrl = sanitizePublicAvatarUrl(avatarUrl);
  const showImage = Boolean(validUrl && failedUrl !== validUrl);

  if (showImage && validUrl) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={validUrl}
        alt={name || "Avatar"}
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(validUrl)}
        className={`${sizeClass} rounded-full object-cover shrink-0 border border-black/[0.08] dark:border-white/[0.12] bg-[var(--surface-subtle)] ${className}`.trim()}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} inline-flex items-center justify-center rounded-full shrink-0 border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] font-display font-bold text-[var(--text-primary)] select-none ${className}`.trim()}
    >
      {getUserAvatarInitials(name)}
    </span>
  );
}
