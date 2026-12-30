"use client";

import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Calendar,
  Check,
  Clapperboard,
  Columns3,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { formatShortPtBrDate } from "@/lib/date-utils";
import {
  matchesActorActivity,
  type WorkspaceParticipant,
} from "@/lib/collaboration/types";
import {
  CONTENT_FORMAT_META,
  getContentPlatforms,
  SOCIAL_PLATFORM_META,
  type CollaborativeAssignee,
  type ContentChecklistItem,
  type ContentFormat,
  type ContentItem,
  type ContentStage,
  type SocialPlatform,
} from "@/lib/storage";
import {
  AssigneeBadges,
  AssigneePicker,
  getAssigneeFirstName,
  getAssigneeInitials,
} from "@/components/sharing/AssigneePicker";
import { ItemActivityPanel } from "@/components/sharing/ItemActivityPanel";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassModal } from "@/components/ui/GlassModal";
import { GlassSelect } from "@/components/ui/GlassSelect";
import {
  SocialPlatformBadge,
  SocialPlatformIcon,
} from "@/components/ui/SocialPlatformIcon";

type ContentViewMode = "kanban" | "schedule";
type ScheduleFilter = "all" | "upcoming" | "posted";
type PlatformFilter = "all" | SocialPlatform;

const PLATFORMS: SocialPlatform[] = [
  "instagram",
  "tiktok",
  "youtube",
  "linkedin",
  "x",
  "threads",
];

const STAGES: { id: ContentStage; label: string; accent: string }[] = [
  { id: "idea", label: "Ideia", accent: "bg-slate-400" },
  { id: "script", label: "Roteiro", accent: "bg-[#7C3AED]" },
  { id: "production", label: "Produção", accent: "bg-amber-400" },
  { id: "scheduled", label: "Agendado", accent: "bg-emerald-400" },
  { id: "posted", label: "Postado", accent: "bg-[var(--accent-lime-fill)]" },
];

const FORMAT_OPTIONS: ContentFormat[] = [
  "reels",
  "shorts",
  "tiktok",
  "long-video",
  "carousel",
  "stories",
  "single-post",
  "thread",
  "article",
  "live",
];

const DEFAULT_CHECKLIST_PRESET: ContentChecklistItem[] = [
  {
    id: "preset-1",
    label: "Validar gancho dos 3 primeiros segundos",
    done: false,
  },
  { id: "preset-2", label: "Finalizar roteiro / legenda", done: false },
  { id: "preset-3", label: "Gravar ou exportar artes", done: false },
  { id: "preset-4", label: "Revisar CTA e agendar", done: false },
];

function ContentEditorContent({
  formId,
  editingItem,
  todayKey,
  isCollaborativeSpace,
  participants,
  readOnly = false,
  onFormInvalid,
  onClose,
  onSave,
}: {
  formId: string;
  editingItem: ContentItem | null;
  todayKey: string;
  isCollaborativeSpace: boolean;
  participants: WorkspaceParticipant[];
  readOnly?: boolean;
  onFormInvalid?: () => void;
  onClose: () => void;
  onSave: (
    payload: Omit<ContentItem, "id" | "createdAt">,
    editingId?: string
  ) => void;
}) {
  const [title, setTitle] = useState(editingItem?.title ?? "");
  const [platforms, setPlatforms] = useState<SocialPlatform[]>(() =>
    editingItem ? getContentPlatforms(editingItem) : ["instagram"]
  );
  const [format, setFormat] = useState<ContentFormat>(
    editingItem?.format ?? "reels"
  );
  const [stage, setStage] = useState<ContentStage>(
    editingItem?.stage ?? "idea"
  );
  const [pillar, setPillar] = useState(
    editingItem?.pillar ?? "Sistemas & Rotina"
  );
  const [scheduledDate, setScheduledDate] = useState(
    editingItem?.scheduledDate ?? todayKey
  );
  const [hook, setHook] = useState(editingItem?.hook ?? "");
  const [script, setScript] = useState(editingItem?.script ?? "");
  const [checklist, setChecklist] = useState<ContentChecklistItem[]>(() =>
    editingItem
      ? editingItem.checklist.map((c) => ({ ...c }))
      : DEFAULT_CHECKLIST_PRESET.map((c) => ({ ...c }))
  );
  const [checkDraft, setCheckDraft] = useState("");
  const [assignees, setAssignees] = useState<CollaborativeAssignee[]>(() =>
    (editingItem?.assignees ?? []).map((a) => ({ ...a }))
  );

  const handleAddCheck = () => {
    if (readOnly) return;
    const clean = checkDraft.trim();
    if (!clean) return;
    setChecklist((prev) => [
      ...prev,
      {
        id: `cc-${Date.now().toString(36)}-${prev.length}`,
        label: clean,
        done: false,
      },
    ]);
    setCheckDraft("");
  };

  const togglePlatform = (p: SocialPlatform) => {
    if (readOnly) return;
    setPlatforms((prev) => {
      if (prev.includes(p)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== p);
      }
      return [...prev, p];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const safePlatforms: SocialPlatform[] =
      platforms.length > 0 ? platforms : ["instagram"];
    onSave(
      {
        title: cleanTitle,
        platform: safePlatforms[0],
        platforms: safePlatforms,
        format,
        stage,
        pillar: pillar.trim() || "Geral",
        scheduledDate: scheduledDate || undefined,
        hook: hook.trim(),
        script: script.trim(),
        checklist,
        assignees: isCollaborativeSpace ? assignees : editingItem?.assignees,
      },
      editingItem?.id
    );
    onClose();
  };

  return (
    <form
      id={formId}
      onSubmit={handleSubmit}
      onInvalid={() => onFormInvalid?.()}
      className="space-y-4"
    >
      <div>
        <label
          htmlFor="content-title"
          className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Título da peça
        </label>
        <input
          id="content-title"
          type="text"
          required
          disabled={readOnly}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex.: Como organizo minha semana em 15 minutos"
          className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm disabled:opacity-75"
        />
      </div>

      {/* Visual 6-Platform Multi-Selector with Official SVG Brand Logos */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Redes sociais
          </label>
          <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
            {platforms.length > 1
              ? `${platforms.length} selecionadas`
              : "Selecione 1 ou mais redes"}
          </span>
        </div>
        <div
          role="group"
          aria-label="Selecionar uma ou mais redes sociais"
          className="grid grid-cols-2 sm:grid-cols-3 gap-2"
        >
          {PLATFORMS.map((p) => {
            const active = platforms.includes(p);
            const isOnlySelected = active && platforms.length === 1;
            return (
              <button
                key={p}
                type="button"
                disabled={readOnly}
                onClick={() => togglePlatform(p)}
                aria-pressed={active}
                title={
                  isOnlySelected
                    ? "Mantenha pelo menos uma rede selecionada"
                    : SOCIAL_PLATFORM_META[p].label
                }
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors shadow-none ${
                  readOnly ? "cursor-default" : "cursor-pointer"
                } ${
                  active
                    ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                    : "bg-black/[0.025] dark:bg-white/[0.03] border-black/[0.08] dark:border-white/[0.08] text-[var(--text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.06]"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <SocialPlatformIcon
                    platform={p}
                    className="h-4 w-4 shrink-0"
                  />
                  <span className="truncate">
                    {SOCIAL_PLATFORM_META[p].label}
                  </span>
                </span>
                {active && (
                  <Check className="h-3.5 w-3.5 shrink-0 stroke-[2.75]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Collaborative Assignee Selector (ONLY in collaborative spaces) */}
      {isCollaborativeSpace && (
        <AssigneePicker
          participants={participants}
          selected={assignees}
          onChange={setAssignees}
          disabled={readOnly}
        />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label
            htmlFor="content-format"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Formato
          </label>
          <GlassSelect
            id="content-format"
            value={format}
            onChange={(val) => setFormat(val as ContentFormat)}
            ariaLabel="Formato do conteúdo"
            disabled={readOnly}
            options={FORMAT_OPTIONS.map((f) => ({
              value: f,
              label: CONTENT_FORMAT_META[f].label,
            }))}
          />
        </div>

        <div>
          <label
            htmlFor="content-stage"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Estágio
          </label>
          <GlassSelect
            id="content-stage"
            value={stage}
            onChange={(val) => setStage(val as ContentStage)}
            ariaLabel="Estágio do conteúdo"
            disabled={readOnly}
            options={STAGES.map((s) => ({
              value: s.id,
              label: s.label,
              swatchClass: s.accent,
            }))}
          />
        </div>

        <div>
          <label
            htmlFor="content-date"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Data prevista
          </label>
          <input
            id="content-date"
            type="date"
            disabled={readOnly}
            value={scheduledDate}
            onChange={(e) => setScheduledDate(e.target.value)}
            className="cl-input w-full rounded-xl px-3 py-2.5 text-sm tabular-nums disabled:opacity-75"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="content-pillar"
          className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Pilar ou tema editorial
        </label>
        <input
          id="content-pillar"
          type="text"
          disabled={readOnly}
          value={pillar}
          onChange={(e) => setPillar(e.target.value)}
          placeholder="Ex.: Hábitos, Bastidores, Design, Produtividade"
          className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm disabled:opacity-75"
        />
      </div>

      <div>
        <label
          htmlFor="content-hook"
          className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Gancho (Hook)
        </label>
        <input
          id="content-hook"
          type="text"
          disabled={readOnly}
          value={hook}
          onChange={(e) => setHook(e.target.value)}
          placeholder="Frase de abertura para prender atenção nos primeiros segundos..."
          className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm disabled:opacity-75"
        />
      </div>

      <div>
        <label
          htmlFor="content-script"
          className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Roteiro / Legenda
        </label>
        <textarea
          id="content-script"
          rows={4}
          disabled={readOnly}
          value={script}
          onChange={(e) => setScript(e.target.value)}
          placeholder="Cenas, tópicos do carrossel, thread ou legenda completa..."
          className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm resize-y disabled:opacity-75"
        />
      </div>

      {/* Checklist de produção */}
      <div className="space-y-2 pt-2 border-t border-[var(--border-glass)]">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-[var(--text-primary)]">
            Checklist de produção
          </label>
          <span className="text-xs text-[var(--text-secondary)] tabular-nums">
            {checklist.filter((c) => c.done).length}/{checklist.length}
          </span>
        </div>

        <div className="space-y-1.5 max-h-40 overflow-y-auto">
          {checklist.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-2"
            >
              <button
                type="button"
                disabled={readOnly}
                onClick={() =>
                  setChecklist((prev) =>
                    prev.map((c) =>
                      c.id === item.id ? { ...c, done: !c.done } : c
                    )
                  )
                }
                aria-label={`Alternar etapa ${item.label}`}
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                  readOnly ? "cursor-default" : "cursor-pointer"
                } ${
                  item.done
                    ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                    : "border-[var(--border-strong)]"
                }`}
              >
                {item.done && <Check className="h-3 w-3 stroke-[3]" />}
              </button>
              <span
                className={`flex-1 text-xs ${
                  item.done
                    ? "line-through text-[var(--text-secondary)]"
                    : "text-[var(--text-primary)]"
                }`}
              >
                {item.label}
              </span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() =>
                    setChecklist((prev) => prev.filter((c) => c.id !== item.id))
                  }
                  aria-label={`Remover etapa ${item.label}`}
                  className="text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {!readOnly && (
          <div className="flex gap-2">
            <input
              type="text"
              value={checkDraft}
              onChange={(e) => setCheckDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddCheck();
                }
              }}
              placeholder="+ Etapa de produção..."
              className="cl-input flex-1 rounded-xl px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={handleAddCheck}
              className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Adicionar
            </button>
          </div>
        )}
      </div>
    </form>
  );
}

export function ContentModule() {
  const { user } = useAuth();
  const {
    state,
    todayKey,
    isCollaborativeSpace,
    getParticipantsForModule,
    activityEntries,
    isReadOnly,
    addContentItem,
    updateContentItem,
    reorderContentItem,
    addContentComment,
    deleteContentItem,
  } = useCreativeLife();

  const currentUserId = user?.id ?? null;

  const [view, setView] = useState<ContentViewMode>("kanban");
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>("all");
  const [scheduleFilter, setScheduleFilter] = useState<ScheduleFilter>("all");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("all");
  const [personFilterMode, setPersonFilterMode] = useState<
    "assigned" | "activity"
  >("assigned");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [mobileModalTab, setMobileModalTab] = useState<"details" | "activity">(
    "details"
  );

  const contentParticipants = useMemo(
    () => (isCollaborativeSpace ? getParticipantsForModule("content") : []),
    [isCollaborativeSpace, getParticipantsForModule]
  );

  const resolvedAssigneeFilter = useMemo(() => {
    if (!isCollaborativeSpace) return "all";
    if (assigneeFilter === "all" || assigneeFilter === "mine") {
      return assigneeFilter;
    }
    return contentParticipants.some((p) => p.id === assigneeFilter)
      ? assigneeFilter
      : "all";
  }, [isCollaborativeSpace, assigneeFilter, contentParticipants]);

  const selectedPersonActorId =
    resolvedAssigneeFilter === "mine"
      ? currentUserId
      : resolvedAssigneeFilter !== "all"
        ? resolvedAssigneeFilter
        : null;

  const selectedPersonActorName = useMemo(() => {
    if (!selectedPersonActorId) return null;
    return (
      contentParticipants.find((p) => p.id === selectedPersonActorId)?.name ??
      null
    );
  }, [selectedPersonActorId, contentParticipants]);

  const editingItem = useMemo(
    () =>
      editingItemId
        ? (state.contentItems.find((c) => c.id === editingItemId) ?? null)
        : null,
    [editingItemId, state.contentItems]
  );

  // HTML5 Drag & Drop state
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<ContentStage | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    itemId: string;
    position: "before" | "after";
  } | null>(null);
  const wasDraggingRef = useRef(false);

  const visibleContentItems = useMemo(() => {
    return state.contentItems.filter((c) => {
      if (
        platformFilter !== "all" &&
        !getContentPlatforms(c).includes(platformFilter)
      ) {
        return false;
      }
      if (selectedPersonActorId) {
        if (personFilterMode === "activity") {
          return matchesActorActivity(
            c,
            selectedPersonActorId,
            selectedPersonActorName,
            activityEntries
          );
        }
        return Boolean(
          c.assignees?.some((a) => a.id === selectedPersonActorId)
        );
      }
      return true;
    });
  }, [
    state.contentItems,
    platformFilter,
    selectedPersonActorId,
    selectedPersonActorName,
    personFilterMode,
    activityEntries,
  ]);

  const stats = useMemo(() => {
    const total = visibleContentItems.length;
    const scheduled = visibleContentItems.filter(
      (c) => c.stage === "scheduled"
    ).length;
    const posted = visibleContentItems.filter(
      (c) => c.stage === "posted"
    ).length;
    return { total, scheduled, posted };
  }, [visibleContentItems]);

  const sortedScheduleItems = useMemo(() => {
    return [...visibleContentItems]
      .filter((item) => {
        if (scheduleFilter === "posted") return item.stage === "posted";
        if (scheduleFilter === "upcoming") return item.stage !== "posted";
        return true;
      })
      .sort((a, b) =>
        (a.scheduledDate ?? "9999-12-31").localeCompare(
          b.scheduledDate ?? "9999-12-31"
        )
      );
  }, [visibleContentItems, scheduleFilter]);

  const openCreateModal = () => {
    if (isReadOnly) return;
    setMobileModalTab("details");
    setEditingItemId(null);
    setModalOpen(true);
  };

  const openEditModal = (item: ContentItem) => {
    setMobileModalTab("details");
    setEditingItemId(item.id);
    setModalOpen(true);
  };

  const handleSave = (
    payload: Omit<ContentItem, "id" | "createdAt">,
    editingId?: string
  ) => {
    if (editingId) {
      updateContentItem(editingId, payload);
    } else {
      addContentItem(payload);
    }
  };

  const resetDragState = () => {
    setDraggedId(null);
    setDragOverStage(null);
    setDropTarget(null);
    window.setTimeout(() => {
      wasDraggingRef.current = false;
    }, 60);
  };

  const handleCardDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    itemId: string
  ) => {
    if (isReadOnly) return;
    wasDraggingRef.current = true;
    setDraggedId(itemId);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", itemId);
  };

  const handleCardDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    targetItem: ContentItem,
    stage: ContentStage
  ) => {
    if (isReadOnly) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    setDragOverStage(stage);

    if (draggedId === targetItem.id) {
      setDropTarget(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const isTopHalf = e.clientY < rect.top + rect.height / 2;
    setDropTarget({
      itemId: targetItem.id,
      position: isTopHalf ? "before" : "after",
    });
  };

  const handleCardDrop = (
    e: React.DragEvent<HTMLDivElement>,
    targetItem: ContentItem,
    stage: ContentStage,
    stageItems: ContentItem[]
  ) => {
    if (isReadOnly) return;
    e.preventDefault();
    e.stopPropagation();
    const sourceId = draggedId || e.dataTransfer.getData("text/plain");
    if (!sourceId || sourceId === targetItem.id) {
      resetDragState();
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const isTopHalf = e.clientY < rect.top + rect.height / 2;

    if (isTopHalf) {
      reorderContentItem(sourceId, stage, targetItem.id);
    } else {
      const targetIndex = stageItems.findIndex((i) => i.id === targetItem.id);
      const nextItem =
        targetIndex !== -1 ? stageItems[targetIndex + 1] : undefined;
      reorderContentItem(sourceId, stage, nextItem?.id ?? null);
    }

    resetDragState();
  };

  const handleColumnDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    stage: ContentStage
  ) => {
    if (isReadOnly) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOverStage(stage);
    setDropTarget(null);
  };

  const handleColumnDragLeave = (
    e: React.DragEvent<HTMLDivElement>,
    stage: ContentStage
  ) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      if (dragOverStage === stage) {
        setDragOverStage(null);
      }
      setDropTarget(null);
    }
  };

  const handleColumnDrop = (
    e: React.DragEvent<HTMLDivElement>,
    stage: ContentStage
  ) => {
    if (isReadOnly) return;
    e.preventDefault();
    const sourceId = draggedId || e.dataTransfer.getData("text/plain");
    if (sourceId) {
      reorderContentItem(sourceId, stage, null);
    }
    resetDragState();
  };

  return (
    <div className="space-y-6">
      {/* Header + Stats + Segmented Switch */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-purple-text)]">
            <Clapperboard className="h-3.5 w-3.5" />
            <span>Estúdio do Criador</span>
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Conteúdo para Redes Sociais
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
            <span className="rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-1 text-[var(--text-primary)]">
              {stats.total} peças no pipeline
            </span>
            <span className="rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-1">
              {stats.scheduled} agendadas
            </span>
            <span className="rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-3 py-1 text-[var(--accent-lime-text)] font-semibold">
              {stats.posted} postadas
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Modo de visualização do conteúdo"
            className="inline-flex rounded-full bg-[var(--surface-glass)] border border-[var(--border-glass)] p-1"
          >
            {(
              [
                { id: "kanban", label: "Pipeline", icon: Columns3 },
                { id: "schedule", label: "Cronograma", icon: Calendar },
              ] as const
            ).map((tab) => {
              const active = view === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setView(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-display text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? "text-[#09090B]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="contentViewSwitch"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute inset-0 rounded-full bg-[#B8FF00]"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {!isReadOnly && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-full bg-[#B8FF00] px-5 py-2.5 font-display text-xs font-bold text-[#09090B] transition-transform hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Novo conteúdo</span>
            </button>
          )}
        </div>
      </section>

      {/* Platform Filter Bar + Collaborative Person Filter Bar */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPlatformFilter("all")}
            className={`rounded-full border px-3.5 py-1.5 font-display text-xs font-semibold transition-colors cursor-pointer ${
              platformFilter === "all"
                ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Todas as redes
          </button>

          {PLATFORMS.map((p) => {
            const active = platformFilter === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setPlatformFilter(p)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-display text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                    : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <SocialPlatformIcon platform={p} className="h-3.5 w-3.5 shrink-0" />
                <span>{SOCIAL_PLATFORM_META[p].shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Collaborative Person Filter Bar (ONLY when isCollaborativeSpace) */}
        {isCollaborativeSpace && contentParticipants.length > 0 && (
          <div
            aria-label="Filtrar peças de conteúdo por colaborador"
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              onClick={() => {
                setAssigneeFilter("all");
                setPersonFilterMode("assigned");
              }}
              aria-pressed={resolvedAssigneeFilter === "all"}
              className={`rounded-full border px-3 py-1 font-display text-[11px] font-semibold transition-colors cursor-pointer ${
                resolvedAssigneeFilter === "all"
                  ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                  : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Todos
            </button>

            <button
              type="button"
              onClick={() => {
                const next = resolvedAssigneeFilter === "mine" ? "all" : "mine";
                setAssigneeFilter(next);
                if (next === "all") setPersonFilterMode("assigned");
              }}
              aria-pressed={resolvedAssigneeFilter === "mine"}
              className={`rounded-full border px-3 py-1 font-display text-[11px] font-semibold transition-colors cursor-pointer ${
                resolvedAssigneeFilter === "mine"
                  ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime-text)]"
                  : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Meus
            </button>

            {contentParticipants
              .filter((participant) => participant.id !== currentUserId)
              .map((participant) => {
                const active = resolvedAssigneeFilter === participant.id;
                return (
                  <button
                    key={participant.id}
                    type="button"
                    onClick={() => {
                      const next = active ? "all" : participant.id;
                      setAssigneeFilter(next);
                      if (next === "all") setPersonFilterMode("assigned");
                    }}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 rounded-full border pl-1 pr-2.5 py-0.5 font-display text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] text-[var(--text-primary)]"
                        : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
                        active
                          ? "bg-[#B8FF00] text-[#09090B]"
                          : "bg-[var(--accent-purple-soft)] border border-[var(--accent-purple-border)] text-[var(--accent-purple-text)]"
                      }`}
                    >
                      {participant.initials ||
                        getAssigneeInitials(participant.name)}
                    </span>
                    <span>{getAssigneeFirstName(participant.name)}</span>
                  </button>
                );
              })}

            {resolvedAssigneeFilter !== "all" && (
              <div
                role="group"
                aria-label="Modo de filtro por colaborador"
                className="inline-flex items-center rounded-full bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.08] dark:border-white/[0.10] p-0.5 ml-0.5"
              >
                <button
                  type="button"
                  aria-pressed={personFilterMode === "assigned"}
                  onClick={() => setPersonFilterMode("assigned")}
                  className={`rounded-full px-2.5 py-0.5 font-display text-[11px] font-semibold transition-colors cursor-pointer ${
                    personFilterMode === "assigned"
                      ? "bg-[#B8FF00] text-[#09090B] shadow-none"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  Responsável
                </button>
                <button
                  type="button"
                  aria-pressed={personFilterMode === "activity"}
                  onClick={() => setPersonFilterMode("activity")}
                  className={`rounded-full px-2.5 py-0.5 font-display text-[11px] font-semibold transition-colors cursor-pointer ${
                    personFilterMode === "activity"
                      ? "bg-[#B8FF00] text-[#09090B] shadow-none"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {resolvedAssigneeFilter === "mine"
                    ? "Feito por mim"
                    : "Feito por ela"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <AnimatePresence mode="wait">
        {view === "kanban" ? (
          <motion.div
            key="kanban-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            {/* 5 Fluid Kanban Columns with HTML5 Drag & Drop (zero arrow buttons, zero desktop clipping) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {STAGES.map((stageObj) => {
                const stageItems = visibleContentItems.filter(
                  (c) => c.stage === stageObj.id
                );
                const isColumnTarget =
                  draggedId !== null && dragOverStage === stageObj.id;

                return (
                  <div
                    key={stageObj.id}
                    onDragOver={(e) => handleColumnDragOver(e, stageObj.id)}
                    onDragLeave={(e) => handleColumnDragLeave(e, stageObj.id)}
                    onDrop={(e) => handleColumnDrop(e, stageObj.id)}
                    className={`min-w-0 glass-surface rim-light rounded-2xl p-3 flex flex-col min-h-[380px] transition-all ${
                      isColumnTarget
                        ? "ring-1 ring-[var(--accent-purple)] bg-[var(--accent-purple-soft)]"
                        : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[var(--border-glass)] min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${stageObj.accent}`}
                        />
                        <h2 className="font-display text-xs font-bold text-[var(--text-primary)] truncate">
                          {stageObj.label}
                        </h2>
                      </div>
                      <span className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
                        {stageItems.length}
                      </span>
                    </div>

                    <div className="space-y-2.5 flex-1 min-w-0">
                      {stageItems.length === 0 ? (
                        <div
                          className={`rounded-xl border border-dashed py-8 px-3 text-center transition-colors ${
                            isColumnTarget
                              ? "border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)]"
                              : "border-[var(--border-glass)]"
                          }`}
                        >
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {isColumnTarget
                              ? `Solte aqui para mover para ${stageObj.label}`
                              : `Sem itens em ${stageObj.label.toLowerCase()}`}
                          </p>
                        </div>
                      ) : (
                        stageItems.map((item) => {
                          const fmt =
                            CONTENT_FORMAT_META[item.format] ??
                            CONTENT_FORMAT_META.reels;
                          const doneChecks = item.checklist.filter(
                            (c) => c.done
                          ).length;
                          const isBeingDragged = draggedId === item.id;
                          const showDropBefore =
                            dropTarget?.itemId === item.id &&
                            dropTarget.position === "before";
                          const showDropAfter =
                            dropTarget?.itemId === item.id &&
                            dropTarget.position === "after";

                          return (
                            <div
                              key={item.id}
                              draggable={!isReadOnly}
                              onDragStart={(e) =>
                                handleCardDragStart(e, item.id)
                              }
                              onDragOver={(e) =>
                                handleCardDragOver(e, item, stageObj.id)
                              }
                              onDrop={(e) =>
                                handleCardDrop(e, item, stageObj.id, stageItems)
                              }
                              onDragEnd={resetDragState}
                              onClick={() => {
                                if (wasDraggingRef.current) return;
                                openEditModal(item);
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  openEditModal(item);
                                }
                              }}
                              aria-label={
                                isReadOnly
                                  ? `Visualizar conteúdo ${item.title}`
                                  : `Abrir ou arrastar conteúdo ${item.title}`
                              }
                              className={`relative min-w-0 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-glass-strong)] p-3 transition-all flex flex-col gap-2.5 select-none hover:border-[var(--border-strong)] ${
                                isReadOnly
                                  ? "cursor-pointer"
                                  : "cursor-grab active:cursor-grabbing"
                              } ${
                                isBeingDragged ? "opacity-40 scale-[0.98]" : ""
                              }`}
                            >
                              {showDropBefore && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute -top-1.5 left-1 right-1 h-0.5 rounded-full bg-[var(--accent-lime-fill)]"
                                />
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-1 min-w-0 max-w-full">
                                  {getContentPlatforms(item).map((p) => (
                                    <SocialPlatformBadge
                                      key={p}
                                      platform={p}
                                      compact
                                    />
                                  ))}
                                  <span
                                    className={`inline-flex items-center max-w-full truncate rounded-full border px-2 py-0.5 text-[10px] font-semibold ${fmt.badgeClass}`}
                                  >
                                    {fmt.label}
                                  </span>
                                </div>

                                {item.scheduledDate && (
                                  <span className="text-[10px] text-[var(--text-secondary)] tabular-nums shrink-0">
                                    {formatShortPtBrDate(item.scheduledDate)}
                                  </span>
                                )}
                              </div>

                              <div className="min-w-0 space-y-1">
                                <h3 className="font-display text-sm font-bold text-[var(--text-primary)] leading-snug line-clamp-2 break-words">
                                  {item.title}
                                </h3>
                                {item.hook && (
                                  <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 break-words">
                                    {item.hook}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-[var(--border-glass)] min-w-0">
                                <span className="max-w-full rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)] truncate">
                                  {item.pillar}
                                </span>
                                {item.checklist.length > 0 && (
                                  <span className="text-[10px] text-[var(--text-secondary)] tabular-nums shrink-0">
                                    {doneChecks}/{item.checklist.length}
                                  </span>
                                )}
                              </div>

                              {isCollaborativeSpace &&
                                item.assignees &&
                                item.assignees.length > 0 && (
                                  <AssigneeBadges
                                    assignees={item.assignees}
                                    maxVisible={2}
                                    compact
                                  />
                                )}

                              {isCollaborativeSpace && item.updatedByName && (
                                <p className="truncate text-[10px] text-[var(--text-secondary)]">
                                  Editado por {item.updatedByName}
                                </p>
                              )}

                              {showDropAfter && (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute -bottom-1.5 left-1 right-1 h-0.5 rounded-full bg-[var(--accent-lime-fill)]"
                                />
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="schedule-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "Todos" },
                  { id: "upcoming", label: "Em produção / Próximos" },
                  { id: "posted", label: "Postados" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setScheduleFilter(f.id)}
                  className={`rounded-full px-3.5 py-1.5 font-display text-xs font-semibold cursor-pointer ${
                    scheduleFilter === f.id
                      ? "bg-[#B8FF00] text-[#09090B]"
                      : "border border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {sortedScheduleItems.length === 0 ? (
              <GlassCard padding="lg" className="text-center">
                <Sparkles className="mx-auto h-6 w-6 text-[var(--accent-lime-text)]" />
                <p className="mt-2.5 text-sm font-medium text-[var(--text-primary)]">
                  Nenhum conteúdo neste filtro.
                </p>
              </GlassCard>
            ) : (
              <div className="space-y-3">
                {sortedScheduleItems.map((item) => {
                  const fmt =
                    CONTENT_FORMAT_META[item.format] ??
                    CONTENT_FORMAT_META.reels;
                  const stageMeta = STAGES.find((s) => s.id === item.stage);
                  const doneChecks = item.checklist.filter((c) => c.done).length;

                  return (
                    <GlassCard key={item.id} padding="sm">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-2 min-w-[76px] shrink-0 text-center">
                            <span className="font-display text-xs font-bold text-[var(--accent-lime-text)] tabular-nums">
                              {item.scheduledDate
                                ? formatShortPtBrDate(item.scheduledDate)
                                : "Sem data"}
                            </span>
                            <span className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                              {stageMeta?.label}
                            </span>
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(() => {
                                const itemPlatforms = getContentPlatforms(item);
                                return itemPlatforms.map((p) => (
                                  <SocialPlatformBadge
                                    key={p}
                                    platform={p}
                                    compact={itemPlatforms.length > 1}
                                  />
                                ));
                              })()}
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${fmt.badgeClass}`}
                              >
                                {fmt.label}
                              </span>
                              <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                                {item.pillar}
                              </span>
                              {item.checklist.length > 0 && (
                                <span className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                                  Checklist {doneChecks}/{item.checklist.length}
                                </span>
                              )}
                            </div>

                            <h3 className="mt-1.5 font-display text-base font-bold text-[var(--text-primary)]">
                              {item.title}
                            </h3>
                            {item.hook && (
                              <p className="mt-0.5 text-xs text-[var(--text-secondary)] line-clamp-1">
                                Gancho: {item.hook}
                              </p>
                            )}
                            {isCollaborativeSpace &&
                              item.assignees &&
                              item.assignees.length > 0 && (
                                <div className="mt-1.5">
                                  <AssigneeBadges
                                    assignees={item.assignees}
                                    maxVisible={2}
                                    compact
                                  />
                                </div>
                              )}
                            {isCollaborativeSpace && item.updatedByName && (
                              <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
                                Editado por {item.updatedByName}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="self-start sm:self-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lime-border)] hover:text-[var(--accent-lime-text)] cursor-pointer shrink-0"
                        >
                          {isReadOnly ? "Ver peça" : "Editar peça"}
                        </button>
                      </div>
                    </GlassCard>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Content Item Editor Modal */}
      {(() => {
        const showActivityPanel = Boolean(isCollaborativeSpace && editingItem);
        const activityEntriesCount = editingItem?.activityHistory?.length ?? 0;

        return (
          <GlassModal
            open={modalOpen && (editingItemId === null || Boolean(editingItem))}
            onClose={() => setModalOpen(false)}
            title={
              editingItem
                ? isReadOnly
                  ? "Detalhes da peça"
                  : "Editar peça de conteúdo"
                : "Novo conteúdo"
            }
            description={
              isReadOnly
                ? "Visualização em Modo Leitura do roteiro, responsáveis e histórico."
                : "Escolha a rede social, formato, gancho, roteiro e checklist de produção."
            }
            maxWidthClass={showActivityPanel ? "max-w-4xl" : "max-w-2xl"}
            footer={
              isReadOnly ? (
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-5 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  {editingItem ? (
                    <button
                      type="button"
                      onClick={() => {
                        deleteContentItem(editingItem.id);
                        setModalOpen(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/15 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Excluir</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      form="content-editor-form"
                      className="rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-5 py-2 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer"
                    >
                      {editingItem ? "Salvar alterações" : "Criar conteúdo"}
                    </button>
                  </div>
                </div>
              )
            }
          >
            {modalOpen && (
              showActivityPanel && editingItem ? (
                <div className="space-y-4">
                  {/* Mobile 2-tab switch (CSS-toggled to preserve unsaved edits) */}
                  <div
                    role="tablist"
                    aria-label="Seções do conteúdo"
                    className="grid grid-cols-2 gap-1.5 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-1 lg:hidden"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mobileModalTab === "details"}
                      onClick={() => setMobileModalTab("details")}
                      className={`rounded-xl px-3 py-2 font-display text-xs font-semibold transition-colors cursor-pointer ${
                        mobileModalTab === "details"
                          ? "bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--text-primary)]"
                          : "border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Detalhes
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mobileModalTab === "activity"}
                      onClick={() => setMobileModalTab("activity")}
                      className={`rounded-xl px-3 py-2 font-display text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                        mobileModalTab === "activity"
                          ? "bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--text-primary)]"
                          : "border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Atividade ({activityEntriesCount})
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.95fr)] gap-6 items-start">
                    <div
                      className={
                        mobileModalTab === "details" ? "block" : "hidden lg:block"
                      }
                    >
                      <ContentEditorContent
                        key={editingItem.id}
                        formId="content-editor-form"
                        editingItem={editingItem}
                        todayKey={todayKey}
                        isCollaborativeSpace={isCollaborativeSpace}
                        participants={contentParticipants}
                        readOnly={isReadOnly}
                        onFormInvalid={() => setMobileModalTab("details")}
                        onClose={() => setModalOpen(false)}
                        onSave={handleSave}
                      />
                    </div>

                    <div
                      className={
                        mobileModalTab === "activity" ? "block" : "hidden lg:block"
                      }
                    >
                      <ItemActivityPanel
                        key={editingItem.id}
                        entries={editingItem.activityHistory ?? []}
                        onAddComment={(text) =>
                          addContentComment(editingItem.id, text)
                        }
                        isReadOnly={isReadOnly}
                        emptyHint="Nenhuma atividade registrada nesta peça ainda."
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <ContentEditorContent
                  key={editingItem?.id ?? "new-content"}
                  formId="content-editor-form"
                  editingItem={editingItem}
                  todayKey={todayKey}
                  isCollaborativeSpace={isCollaborativeSpace}
                  participants={contentParticipants}
                  readOnly={isReadOnly}
                  onClose={() => setModalOpen(false)}
                  onSave={handleSave}
                />
              )
            )}
          </GlassModal>
        );
      })()}
    </div>
  );
}
