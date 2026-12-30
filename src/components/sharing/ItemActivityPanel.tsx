"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Eye, MessageSquare, Send } from "lucide-react";
import type { ItemActivityEntry } from "@/lib/storage";
import { getAssigneeInitials } from "@/components/sharing/AssigneePicker";

interface ItemActivityPanelProps {
  entries: ItemActivityEntry[];
  onAddComment: (text: string) => void;
  isReadOnly: boolean;
  emptyHint?: string;
}

const MAX_COMMENT_LENGTH = 500;

function formatActivityTimestamp(iso: string, nowMs: number): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return "";

  const diffSec = Math.max(0, Math.floor((nowMs - timestamp) / 1000));
  if (diffSec < 45) return "agora";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours} h`;

  const date = new Date(timestamp);
  try {
    const dayMonth = new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "short",
    })
      .format(date)
      .replace(".", "");
    const time = new Intl.DateTimeFormat("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
    return `${dayMonth} às ${time}`;
  } catch {
    return iso.slice(0, 10);
  }
}

export function ItemActivityPanel({
  entries,
  onAddComment,
  isReadOnly,
  emptyHint = "Nenhuma atividade registrada ainda.",
}: ItemActivityPanelProps) {
  const [showDetails, setShowDetails] = useState(true);
  const [commentDraft, setCommentDraft] = useState("");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const visibleEntries = useMemo(() => {
    if (showDetails) return entries;
    return entries.filter((entry) => entry.entryType === "comment");
  }, [entries, showDetails]);

  const trimmedDraft = commentDraft.trim();

  const handleSendComment = () => {
    if (isReadOnly || !trimmedDraft) return;
    onAddComment(trimmedDraft.slice(0, MAX_COMMENT_LENGTH));
    setCommentDraft("");
    setNowMs(Date.now());
  };

  return (
    <div className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-4 flex flex-col gap-3.5">
      {/* Header + Filter Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--accent-lime-text)]" />
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] truncate">
            Atividade e comentários
          </h3>
        </div>

        <button
          type="button"
          onClick={() => setShowDetails((prev) => !prev)}
          className="shrink-0 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          {showDetails ? "Só comentários" : "Mostrar detalhes"}
        </button>
      </div>

      {/* Comment Composer or Read-Only Notice */}
      {isReadOnly ? (
        <div className="flex items-start gap-2 rounded-xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] px-3 py-2.5 text-xs text-[var(--text-secondary)]">
          <Eye className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[var(--accent-lime-text)]" />
          <span>
            Modo Leitura: você pode acompanhar comentários e histórico, sem
            enviar novos comentários.
          </span>
        </div>
      ) : (
        <div className="space-y-2">
          <label htmlFor="item-comment-composer" className="sr-only">
            Escrever um comentário
          </label>
          <textarea
            id="item-comment-composer"
            rows={2}
            maxLength={MAX_COMMENT_LENGTH}
            value={commentDraft}
            onChange={(e) => setCommentDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                handleSendComment();
              }
            }}
            placeholder="Escrever um comentário..."
            className="cl-input w-full rounded-xl px-3 py-2 text-xs leading-relaxed resize-none"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-[var(--text-secondary)] tabular-nums">
              {commentDraft.length > 0
                ? `${commentDraft.length}/${MAX_COMMENT_LENGTH}`
                : "Ctrl+Enter para enviar"}
            </span>
            <button
              type="button"
              disabled={!trimmedDraft}
              onClick={handleSendComment}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-3.5 py-1.5 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Send className="h-3 w-3" />
              <span>Enviar</span>
            </button>
          </div>
        </div>
      )}

      {/* Chronological Timeline (Newest First) */}
      <div className="max-h-[340px] lg:max-h-[420px] overflow-y-auto pr-1 space-y-2.5">
        {visibleEntries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-black/[0.08] dark:border-white/[0.08] px-3 py-6 text-center">
            <p className="text-xs text-[var(--text-secondary)]">
              {showDetails
                ? emptyHint
                : "Nenhum comentário registrado neste item ainda."}
            </p>
          </div>
        ) : (
          visibleEntries.map((entry) => {
            const formattedTime = formatActivityTimestamp(
              entry.createdAt,
              nowMs
            );
            const isComment = entry.entryType === "comment";

            return (
              <div key={entry.id} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] font-display text-[10px] font-bold text-[var(--accent-purple-text)]"
                >
                  {getAssigneeInitials(entry.actorName)}
                </span>

                <div className="min-w-0 flex-1 space-y-1">
                  {isComment ? (
                    <>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                        <span className="font-display text-xs font-bold text-[var(--text-primary)] truncate">
                          {entry.actorName}
                        </span>
                        {formattedTime && (
                          <span className="text-[10px] text-[var(--text-secondary)] tabular-nums shrink-0">
                            {formattedTime}
                          </span>
                        )}
                      </div>
                      <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.08] px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap break-words">
                        {entry.message}
                      </div>
                    </>
                  ) : (
                    <div className="space-y-0.5 pt-0.5">
                      <p className="text-xs leading-snug text-[var(--text-secondary)] break-words">
                        <strong className="font-semibold text-[var(--text-primary)]">
                          {entry.actorName}
                        </strong>{" "}
                        <span>{entry.message}</span>
                      </p>
                      {formattedTime && (
                        <p className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                          {formattedTime}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
