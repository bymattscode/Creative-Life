"use client";

import React from "react";
import { Check, Users } from "lucide-react";
import type { CollaborativeAssignee } from "@/lib/storage";
import type { WorkspaceParticipant } from "@/lib/collaboration/types";
import { UserAvatar } from "@/components/ui/UserAvatar";

export function getAssigneeInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return "CL";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getAssigneeFirstName(name: string): string {
  const clean = name.trim();
  if (!clean) return "Colaborador";
  return clean.split(/\s+/)[0] || clean;
}

interface AssigneeBadgesProps {
  assignees?: CollaborativeAssignee[];
  maxVisible?: number;
  compact?: boolean;
}

export function AssigneeBadges({
  assignees,
  maxVisible = 2,
  compact = false,
}: AssigneeBadgesProps) {
  if (!assignees || assignees.length === 0) return null;

  const visible = assignees.slice(0, maxVisible);
  const extraCount = assignees.length - visible.length;

  return (
    <span className="inline-flex flex-wrap items-center gap-1 min-w-0">
      {visible.map((person) => (
        <span
          key={person.id}
          title={`Responsável: ${person.name}`}
          className={`inline-flex items-center gap-1 rounded-full border border-black/[0.08] dark:border-white/[0.10] bg-black/[0.03] dark:bg-white/[0.05] text-[var(--text-primary)] ${
            compact
              ? "pl-0.5 pr-1.5 py-0.5 text-[10px]"
              : "pl-1 pr-2 py-0.5 text-[11px]"
          } font-medium max-w-[120px]`}
        >
          <UserAvatar
            name={person.name}
            avatarUrl={person.avatarUrl}
            size="2xs"
          />
          <span className="truncate">{getAssigneeFirstName(person.name)}</span>
        </span>
      ))}
      {extraCount > 0 && (
        <span
          title={assignees
            .slice(maxVisible)
            .map((a) => a.name)
            .join(", ")}
          className={`inline-flex items-center rounded-full border border-black/[0.08] dark:border-white/[0.10] bg-black/[0.03] dark:bg-white/[0.05] font-display font-semibold text-[var(--text-secondary)] tabular-nums ${
            compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"
          }`}
        >
          +{extraCount}
        </span>
      )}
    </span>
  );
}

interface AssigneePickerProps {
  participants: WorkspaceParticipant[];
  selected: CollaborativeAssignee[];
  onChange: (next: CollaborativeAssignee[]) => void;
  disabled?: boolean;
}

export function AssigneePicker({
  participants,
  selected,
  onChange,
  disabled = false,
}: AssigneePickerProps) {
  const selectedIds = new Set(selected.map((a) => a.id));

  // Merge active participants with any previously assigned user still on the item
  const allOptions: Array<{
    id: string;
    name: string;
    avatarUrl?: string | null;
  }> = [];
  const seenIds = new Set<string>();

  for (const participant of participants) {
    if (!participant.id || seenIds.has(participant.id)) continue;
    seenIds.add(participant.id);
    allOptions.push({
      id: participant.id,
      name: participant.name,
      avatarUrl: participant.avatarUrl ?? null,
    });
  }

  for (const item of selected) {
    if (!item.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    allOptions.push({
      id: item.id,
      name: item.name,
      avatarUrl: item.avatarUrl ?? null,
    });
  }

  const handleToggle = (option: {
    id: string;
    name: string;
    avatarUrl?: string | null;
  }) => {
    if (disabled) return;
    if (selectedIds.has(option.id)) {
      onChange(selected.filter((a) => a.id !== option.id));
    } else {
      onChange([
        ...selected,
        option.avatarUrl
          ? { id: option.id, name: option.name, avatarUrl: option.avatarUrl }
          : { id: option.id, name: option.name },
      ]);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
          <Users className="h-3.5 w-3.5" />
          <span>Responsável</span>
        </span>
        {selected.length > 0 && (
          <span className="text-[11px] font-semibold text-[var(--accent-lime-text)] tabular-nums">
            {selected.length}{" "}
            {selected.length === 1 ? "selecionado" : "selecionados"}
          </span>
        )}
      </div>

      {disabled ? (
        selected.length === 0 ? (
          <p className="rounded-xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] px-3 py-2 text-xs text-[var(--text-secondary)]">
            Sem responsável definido
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {selected.map((person) => (
              <span
                key={person.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] pl-1.5 pr-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
              >
                <UserAvatar
                  name={person.name}
                  avatarUrl={person.avatarUrl}
                  size="xs"
                />
                <span className="truncate max-w-[150px]">{person.name}</span>
              </span>
            ))}
          </div>
        )
      ) : allOptions.length === 0 ? (
        <p className="rounded-xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] px-3 py-2 text-xs text-[var(--text-secondary)]">
          Nenhum participante com acesso a esta área.
        </p>
      ) : (
        <div
          role="group"
          aria-label="Selecionar responsáveis"
          className="flex flex-wrap gap-1.5"
        >
          {allOptions.map((option) => {
            const isSelected = selectedIds.has(option.id);
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleToggle(option)}
                className={`inline-flex items-center gap-1.5 rounded-full border pl-1.5 pr-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  isSelected
                    ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--text-primary)]"
                    : "bg-black/[0.025] dark:bg-white/[0.03] border-black/[0.08] dark:border-white/[0.08] text-[var(--text-secondary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] hover:text-[var(--text-primary)]"
                }`}
              >
                <UserAvatar
                  name={option.name}
                  avatarUrl={option.avatarUrl}
                  size="xs"
                />
                <span className="truncate max-w-[140px]">{option.name}</span>
                {isSelected && (
                  <Check className="h-3 w-3 shrink-0 text-[var(--accent-lime-text)] stroke-[2.75]" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
