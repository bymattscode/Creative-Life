"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Users, X } from "lucide-react";
import type { WorkspaceParticipant } from "@/lib/collaboration/types";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { getAssigneeFirstName } from "@/components/sharing/AssigneePicker";

export type CollaboratorFilterMode = "assigned" | "activity";

interface CollaboratorFilterDropdownProps {
  participants: WorkspaceParticipant[];
  currentUserId: string | null;
  currentUserName?: string | null;
  currentUserAvatarUrl?: string | null;
  selectedActorId: string; // "all" | "mine" | participant.id
  mode: CollaboratorFilterMode;
  onChangeActor: (actorId: string) => void;
  onChangeMode: (mode: CollaboratorFilterMode) => void;
  ariaLabel?: string;
}

interface PopoverPosition {
  top: number;
  bottom: number;
  left: number;
  width: number;
  openUpward: boolean;
}

const emptySubscribe = () => () => {};

export function CollaboratorFilterDropdown({
  participants,
  currentUserId,
  currentUserName,
  currentUserAvatarUrl,
  selectedActorId,
  mode,
  onChangeActor,
  onChangeMode,
  ariaLabel = "Filtrar por pessoa",
}: CollaboratorFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<PopoverPosition | null>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const computePosition = useCallback((): PopoverPosition | null => {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return null;
    const rect = el.getBoundingClientRect();
    const popoverWidth = Math.min(272, window.innerWidth - 16);
    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - popoverWidth - 8)
    );
    const openUpward = window.innerHeight - rect.bottom < 280 && rect.top > 280;
    const top = rect.bottom + 6;
    const bottom = window.innerHeight - rect.top + 6;
    return {
      top,
      bottom,
      left,
      width: popoverWidth,
      openUpward,
    };
  }, []);

  const updatePosition = useCallback(() => {
    const next = computePosition();
    if (next) {
      setPosition(next);
    }
  }, [computePosition]);

  const toggleOpen = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const next = computePosition();
    if (next) {
      setPosition(next);
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };

    const handleScroll = (e: Event) => {
      if (popoverRef.current?.contains(e.target as Node)) {
        return;
      }
      updatePosition();
    };

    const handleResize = () => {
      updatePosition();
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc, true);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc, true);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleResize);
    };
  }, [open, updatePosition]);

  if (participants.length === 0) return null;

  const selfParticipant = currentUserId
    ? participants.find((p) => p.id === currentUserId)
    : undefined;
  const selfName = selfParticipant?.name || currentUserName || "Você";
  const selfAvatarUrl =
    selfParticipant?.avatarUrl ?? currentUserAvatarUrl ?? null;

  const otherParticipants = participants.filter(
    (p) => p.id !== currentUserId
  );

  const isActive = selectedActorId !== "all";
  const selectedParticipant =
    selectedActorId === "mine"
      ? { name: selfName, label: "Meus", avatarUrl: selfAvatarUrl }
      : isActive
        ? (() => {
            const found = participants.find((p) => p.id === selectedActorId);
            return found
              ? {
                  name: found.name,
                  label: getAssigneeFirstName(found.name),
                  avatarUrl: found.avatarUrl ?? null,
                }
              : null;
          })()
        : null;

  const modeLabel =
    mode === "assigned" ? "Responsável" : "Criadas / editadas";

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChangeActor("all");
    onChangeMode("assigned");
    setOpen(false);
  };

  const popoverNode =
    isClient && position
      ? createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={popoverRef}
                role="dialog"
                aria-label={ariaLabel}
                initial={{
                  opacity: 0,
                  y: position.openUpward ? 6 : -6,
                  scale: 0.97,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: position.openUpward ? 4 : -4,
                  scale: 0.97,
                }}
                transition={{ duration: 0.14 }}
                style={{
                  position: "fixed",
                  left: position.left,
                  width: position.width,
                  ...(position.openUpward
                    ? { bottom: position.bottom }
                    : { top: position.top }),
                }}
                className="z-[70] rounded-2xl bg-white/95 dark:bg-[#0B0D14]/95 backdrop-blur-xl border border-black/[0.10] dark:border-white/[0.10] shadow-[0_20px_50px_rgba(15,23,42,0.18)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.75)] p-2 space-y-2"
              >
                {/* Mode segmented switch */}
                <div
                  role="group"
                  aria-label="Critério do filtro"
                  className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={mode === "assigned"}
                    onClick={() => onChangeMode("assigned")}
                    className={`rounded-lg px-2 py-1.5 font-display text-[11px] font-semibold transition-colors cursor-pointer ${
                      mode === "assigned"
                        ? "bg-black/[0.08] text-slate-900 border border-black/[0.14] dark:bg-white/[0.12] dark:text-white dark:border-white/[0.15]"
                        : "border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Responsável
                  </button>
                  <button
                    type="button"
                    aria-pressed={mode === "activity"}
                    onClick={() => onChangeMode("activity")}
                    className={`rounded-lg px-2 py-1.5 font-display text-[11px] font-semibold transition-colors cursor-pointer ${
                      mode === "activity"
                        ? "bg-black/[0.08] text-slate-900 border border-black/[0.14] dark:bg-white/[0.12] dark:text-white dark:border-white/[0.15]"
                        : "border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Criadas / editadas
                  </button>
                </div>

                <div className="border-t border-black/[0.06] dark:border-white/[0.06] pt-1.5 space-y-0.5 max-h-60 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeActor("all");
                      onChangeMode("assigned");
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                      selectedActorId === "all"
                        ? "bg-black/[0.05] dark:bg-white/[0.08] text-[var(--text-primary)] font-semibold"
                        : "text-[var(--text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-black/[0.06] dark:bg-white/[0.08] text-[var(--text-secondary)]">
                        <Users className="h-3 w-3" />
                      </span>
                      <span className="truncate font-display">Todos</span>
                    </span>
                    {selectedActorId === "all" && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-lime-text)]" />
                    )}
                  </button>

                  {currentUserId && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeActor("mine");
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                        selectedActorId === "mine"
                          ? "bg-black/[0.05] dark:bg-white/[0.08] text-[var(--text-primary)] font-semibold"
                          : "text-[var(--text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <UserAvatar
                          name={selfName}
                          avatarUrl={selfAvatarUrl}
                          size="xs"
                        />
                        <span className="truncate font-display">Meus</span>
                      </span>
                      {selectedActorId === "mine" && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-lime-text)]" />
                      )}
                    </button>
                  )}

                  {otherParticipants.map((participant) => {
                    const selected = selectedActorId === participant.id;
                    return (
                      <button
                        key={participant.id}
                        type="button"
                        onClick={() => {
                          onChangeActor(participant.id);
                          setOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                          selected
                            ? "bg-black/[0.05] dark:bg-white/[0.08] text-[var(--text-primary)] font-semibold"
                            : "text-[var(--text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <UserAvatar
                            name={participant.name}
                            avatarUrl={participant.avatarUrl}
                            size="xs"
                          />
                          <span className="truncate font-display">
                            {participant.name}
                          </span>
                        </span>
                        {selected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-lime-text)]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div className="relative inline-flex items-center" ref={triggerRef}>
      {isActive && selectedParticipant ? (
        <div className="inline-flex items-center rounded-full bg-black/[0.08] text-slate-900 border border-black/[0.14] dark:bg-white/[0.12] dark:text-white dark:border-white/[0.15] text-xs font-medium">
          <button
            type="button"
            onClick={toggleOpen}
            aria-expanded={open}
            aria-haspopup="dialog"
            aria-label={ariaLabel}
            className="inline-flex items-center gap-1.5 pl-1.5 pr-1.5 py-1.5 cursor-pointer"
          >
            <UserAvatar
              name={selectedParticipant.name}
              avatarUrl={selectedParticipant.avatarUrl}
              size="2xs"
            />
            <span className="max-w-[170px] truncate font-display font-semibold">
              {selectedParticipant.label} · {modeLabel}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 opacity-75 transition-transform ${
                open ? "rotate-180" : ""
              }`}
            />
          </button>
          <button
            type="button"
            onClick={handleClear}
            aria-label="Limpar filtro de pessoa"
            title="Limpar filtro de pessoa"
            className="mr-1 flex h-5 w-5 items-center justify-center rounded-full hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={ariaLabel}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Users className="h-3.5 w-3.5 shrink-0" />
          <span className="font-display font-semibold">Pessoas</span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>
      )}

      {popoverNode}
    </div>
  );
}
