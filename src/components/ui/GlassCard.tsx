"use client";

import React from "react";

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  interactive?: boolean;
  padding?: "none" | "sm" | "md" | "lg";
}

const PADDING_MAP = {
  none: "",
  sm: "p-4",
  md: "p-5 sm:p-6",
  lg: "p-6 sm:p-8",
};

export function GlassCard({
  children,
  interactive = true,
  padding = "md",
  className = "",
  ...rest
}: GlassCardProps) {
  return (
    <div
      className={`glass-surface rim-light rounded-2xl transition-colors duration-200 ${
        interactive ? "hover:border-[var(--border-strong)]" : ""
      } ${PADDING_MAP[padding]} ${className}`}
      {...rest}
    >
      <div className="relative z-[1] h-full">{children}</div>
    </div>
  );
}
