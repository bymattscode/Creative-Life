"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { History, RefreshCw } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { getAssigneeFirstName } from "@/components/sharing/AssigneePicker";
import { UserAvatar } from "@/components/ui/UserAvatar";
import {
  SHAREABLE_MODULE_LABELS,
  type ActivityAction,
  type ShareableModuleId,
} from "@/lib/collaboration/types";

const ACTION_VERBS: Record<ActivityAction, string> = {
  created: "criou",
  updated: "editou",
  completed: "concluiu",
  deleted: "removeu",
  moved: "moveu",
  joined: "entrou no espaço",
  commented: "comentou em",
};

function formatRelativeTime(iso: string): string {
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) return "agora";
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 45) return "agora";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `há ${diffDays} d`;
  return new Date(timestamp).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
}

function getModuleLabel(mod: ShareableModuleId | "workspace"): string {
  if (mod === "workspace") return "Quadro";
  return SHAREABLE_MODULE_LABELS[mod] ?? mod;
}

export function RecentActivityPopover() {
  const { user } = useAuth();
  const {
    isCollaborativeSpace,
    activityEntries,
    activityActors,
    isActivityLoading,
    refreshActivity,
  } = useCreativeLife();

  const [open, setOpen] = useState(false);
  const [actorFilter, setActorFilter] = useState<string>("all");
  const containerRef = useRef<HTMLDivElement>(null);
  const currentUserId = user?.id ?? null;

  const filterActors = useMemo(() => {
    const map = new Map<string, { name: string; avatarUrl: string | null }>();
    for (const actor of activityActors) {
      if (actor.id && !map.has(actor.id)) {
        map.set(actor.id, {
          name: actor.name,
          avatarUrl: actor.avatarUrl ?? null,
        });
      }
    }
    for (const entry of activityEntries) {
      if (!entry.actorId) continue;
      const existing = map.get(entry.actorId);
      if (!existing) {
        map.set(entry.actorId, {
          name: entry.actorName,
          avatarUrl: entry.actorAvatarUrl ?? null,
        });
      } else if (!existing.avatarUrl && entry.actorAvatarUrl) {
        existing.avatarUrl = entry.actorAvatarUrl;
      }
    }
    const list = Array.from(map.entries()).map(([id, info]) => ({
      id,
      label: id === currentUserId ? "Você" : getAssigneeFirstName(info.name),
      fullName: info.name,
      avatarUrl: info.avatarUrl,
    }));
    list.sort((a, b) => {
      if (a.id === currentUserId) return -1;
      if (b.id === currentUserId) return 1;
      return a.label.localeCompare(b.label, "pt-BR");
    });
    return list;
  }, [activityActors, activityEntries, currentUserId]);

  const resolvedActorFilter =
    actorFilter === "all" || filterActors.some((a) => a.id === actorFilter)
      ? actorFilter
      : "all";

  const filteredEntries = useMemo(() => {
    if (resolvedActorFilter === "all") return activityEntries;
    return activityEntries.filter(
      (entry) => entry.actorId === resolvedActorFilter
    );
  }, [activityEntries, resolvedActorFilter]);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc, true);
    };
  }, [open]);

  if (!isCollaborativeSpace) {
    return null;
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) {
            void refreshActivity();
          }
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Atividade recente"
        title="Atividade recente"
        className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        <History className="h-4 w-4" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Atividade recente do espaço"
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.16 }}
            className="fixed left-4 right-4 top-[calc(4.75rem+env(safe-area-inset-top))] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-3 sm:w-80 z-50 rounded-2xl rim-light bg-[var(--surface-popover)] backdrop-blur-2xl border border-[var(--border-strong)] p-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-glass)]">
              <div>
                <h3 className="font-display text-xs font-bold text-[var(--text-primary)]">
                  Atividade recente
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Últimas ações neste espaço
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshActivity()}
                disabled={isActivityLoading}
                aria-label="Atualizar atividades"
                title="Atualizar atividades"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isActivityLoading ? "animate-spin" : ""}`}
                />
              </button>
            </div>

            {filterActors.length > 0 && (
              <div
                role="group"
                aria-label="Filtrar atividades por colaborador"
                className="flex items-center gap-1 overflow-x-auto py-2 border-b border-[var(--border-glass)]"
              >
                <button
                  type="button"
                  aria-pressed={resolvedActorFilter === "all"}
                  onClick={() => setActorFilter("all")}
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 font-display text-[11px] font-semibold transition-colors cursor-pointer ${
                    resolvedActorFilter === "all"
                      ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                      : "border-black/[0.08] dark:border-white/[0.10] bg-black/[0.03] dark:bg-white/[0.04] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  Todos
                </button>
                {filterActors.map((actor) => {
                  const active = resolvedActorFilter === actor.id;
                  return (
                    <button
                      key={actor.id}
                      type="button"
                      title={actor.fullName}
                      aria-pressed={active}
                      onClick={() =>
                        setActorFilter(active ? "all" : actor.id)
                      }
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border pl-1 pr-2.5 py-0.5 font-display text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                          : "border-black/[0.08] dark:border-white/[0.10] bg-black/[0.03] dark:bg-white/[0.04] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <UserAvatar
                        name={actor.fullName}
                        avatarUrl={actor.avatarUrl}
                        size="2xs"
                      />
                      <span>{actor.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {filteredEntries.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-xs text-[var(--text-secondary)]">
                  {isActivityLoading
                    ? "Carregando histórico..."
                    : resolvedActorFilter !== "all"
                      ? "Nenhuma atividade deste colaborador ainda."
                      : "Nenhuma atividade registrada ainda."}
                </p>
              </div>
            ) : (
              <ul className="mt-2 max-h-80 space-y-1.5 overflow-y-auto pr-0.5">
                {filteredEntries.slice(0, 30).map((entry) => {
                  const verb = ACTION_VERBS[entry.action] ?? "atualizou";
                  return (
                    <li
                      key={entry.id}
                      className="flex items-start gap-2.5 rounded-xl px-2 py-2 hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <UserAvatar
                        name={entry.actorName}
                        avatarUrl={entry.actorAvatarUrl}
                        size="sm"
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs leading-snug text-[var(--text-primary)]">
                          <strong className="font-semibold">
                            {entry.actorName}
                          </strong>{" "}
                          <span className="text-[var(--text-secondary)]">
                            {verb}
                          </span>
                          {entry.action !== "joined" && entry.entityTitle && (
                            <>
                              {" "}
                              <span className="font-medium">
                                &ldquo;{entry.entityTitle}&rdquo;
                              </span>
                            </>
                          )}
                        </p>
                        <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
                          <span className="rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2 py-0.5 font-medium">
                            {getModuleLabel(entry.module)}
                          </span>
                          <span>·</span>
                          <span>{formatRelativeTime(entry.createdAt)}</span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
