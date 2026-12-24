"use client";

import React from "react";
import { motion } from "framer-motion";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { MODULE_METADATA, type ModuleId } from "@/lib/storage";
import { MODULE_ICONS } from "./TopNav";

const MODULE_ORDER: ModuleId[] = [
  "overview",
  "week",
  "habits",
  "goals",
  "reading",
  "notes",
  "content",
];

export function MobileDock() {
  const { state, isSandbox, activeModule, setActiveModule } = useCreativeLife();

  const visibleModules = MODULE_ORDER.filter(
    (id) => id === "overview" || state.profile.enabledModules.includes(id)
  );

  return (
    <nav
      aria-label="Navegação inferior"
      className={
        isSandbox
          ? "lg:hidden sticky bottom-2 z-20 pointer-events-none px-2 pb-2 mt-4"
          : "lg:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none px-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      }
    >
      <div className="pointer-events-auto mx-auto max-w-lg rounded-2xl bg-[var(--surface-glass-strong)] backdrop-blur-2xl border border-[var(--border-glass)] shadow-[inset_0_1px_0_var(--border-rim-top),var(--shadow-nav)] p-1">
        <div
          className="grid gap-0"
          style={{
            gridTemplateColumns: `repeat(${visibleModules.length}, minmax(0, 1fr))`,
          }}
        >
          {visibleModules.map((id) => {
            const isActive = activeModule === id;
            const Icon = MODULE_ICONS[id];
            const meta = MODULE_METADATA[id];

            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveModule(id)}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-0 py-1.5 transition-colors cursor-pointer ${
                  isActive
                    ? "text-[#09090B]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId={
                      isSandbox ? "sandboxMobileNavPill" : "mobileNavPill"
                    }
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-[#B8FF00] lime-glow"
                  />
                )}
                <Icon
                  className={`relative z-10 h-4 w-4 shrink-0 ${
                    isActive
                      ? "text-[#09090B]"
                      : "text-[var(--text-secondary)]"
                  }`}
                />
                <span className="relative z-10 text-[10px] font-display font-semibold tracking-tight leading-none truncate max-w-full">
                  {meta.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
