"use client";

import React from "react";
import { SOCIAL_PLATFORM_META, type SocialPlatform } from "@/lib/storage";

interface SocialPlatformIconProps {
  platform: SocialPlatform;
  className?: string;
}

export function SocialPlatformIcon({
  platform,
  className = "h-3.5 w-3.5",
}: SocialPlatformIconProps) {
  switch (platform) {
    case "instagram":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="3"
            y="3"
            width="18"
            height="18"
            rx="5.2"
            stroke="currentColor"
            strokeWidth="2"
          />
          <circle
            cx="12"
            cy="12"
            r="4.2"
            stroke="currentColor"
            strokeWidth="2"
          />
          <circle cx="17.3" cy="6.7" r="1.25" fill="currentColor" />
        </svg>
      );
    case "tiktok":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className={className}
        >
          <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z" />
        </svg>
      );
    case "youtube":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className={className}
        >
          <path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.93 4.78 12 4.78 12 4.78s-5.93 0-7.64.46A2.75 2.75 0 0 0 2.42 7.2 28.8 28.8 0 0 0 2 12a28.8 28.8 0 0 0 .42 4.81 2.75 2.75 0 0 0 1.94 1.95c1.71.46 7.64.46 7.64.46s5.93 0 7.64-.46a2.75 2.75 0 0 0 1.94-1.95A28.8 28.8 0 0 0 22 12a28.8 28.8 0 0 0-.42-4.81ZM10 15.22V8.78L15.6 12 10 15.22Z" />
        </svg>
      );
    case "linkedin":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className={className}
        >
          <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2ZM8.34 18.34H5.67v-8.6h2.67v8.6ZM7 8.58a1.55 1.55 0 1 1 0-3.1 1.55 1.55 0 0 1 0 3.1Zm11.34 9.76h-2.66v-4.18c0-1-.02-2.28-1.39-2.28-1.39 0-1.6 1.09-1.6 2.21v4.25h-2.67v-8.6h2.56v1.18h.04c.36-.68 1.23-1.39 2.53-1.39 2.7 0 3.2 1.78 3.2 4.09v4.72Z" />
        </svg>
      );
    case "x":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className={className}
        >
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
        </svg>
      );
    case "threads":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M16.75 11.4c-.13-2.65-1.56-4.2-4.27-4.22-1.88-.01-3.36.79-4.12 2.13l1.72 1.18c.49-.74 1.28-1.14 2.38-1.13 1.41.01 2.13.68 2.21 1.98-.88-.24-1.86-.32-2.9-.24-2.55.18-4.18 1.56-4.05 3.69.11 1.85 1.53 3.26 3.74 3.24 1.66-.01 2.94-.68 3.64-1.88.49-.84.74-1.91.77-3.18.88.53 1.48 1.27 1.67 2.26.27 1.4-.15 3.31-1.93 4.49-1.26.83-2.86 1.15-4.77 1.01-3.44-.25-5.73-2.59-5.8-6.48-.08-4.04 2.24-6.51 5.83-6.75 2.02-.14 3.73.32 4.95 1.33.63.53 1.09 1.2 1.38 1.99l1.94-.68c-.4-1.13-1.08-2.12-2.01-2.9-1.63-1.36-3.85-2.01-6.41-1.84-4.73.32-7.82 3.71-7.72 8.88.09 5.02 3.24 8.21 7.82 8.54 2.36.17 4.4-.27 6.06-1.36 2.66-1.76 3.3-4.63 2.84-6.8-.34-1.6-1.29-2.81-2.96-3.57Zm-5.15 4.45c-1.02.06-1.76-.44-1.82-1.21-.05-.75.56-1.45 1.94-1.55.97-.07 1.88.02 2.71.24-.17 1.68-1.15 2.43-2.83 2.52Z"
            fill="currentColor"
          />
        </svg>
      );
  }
}

const PLATFORM_PILL_STYLES: Record<SocialPlatform, string> = {
  instagram:
    "border-pink-500/30 bg-pink-500/10 text-pink-700 dark:text-pink-300",
  tiktok:
    "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
  youtube:
    "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
  linkedin:
    "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  x: "border-[var(--border-strong)] bg-[var(--surface-hover)] text-[var(--text-primary)]",
  threads:
    "border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]",
};

export function SocialPlatformBadge({
  platform,
  compact = false,
}: {
  platform: SocialPlatform;
  compact?: boolean;
}) {
  const meta = SOCIAL_PLATFORM_META[platform];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${PLATFORM_PILL_STYLES[platform]}`}
    >
      <SocialPlatformIcon platform={platform} className="h-3 w-3 shrink-0" />
      {!compact && <span>{meta.shortLabel}</span>}
    </span>
  );
}
