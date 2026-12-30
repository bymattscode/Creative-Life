"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Calendar,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Inbox,
  Plus,
  Repeat,
  Sparkles,
  Tag,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import {
  addDays,
  doesTaskOccurOnDate,
  formatMonthYearPtBr,
  formatPtBrDate,
  formatShortPtBrDate,
  getMonthCalendarDays,
  getWeekDays,
  isTaskCompletedOnDate,
  parseDateKey,
} from "@/lib/date-utils";
import {
  matchesActorActivity,
  type WorkspaceParticipant,
} from "@/lib/collaboration/types";
import {
  TASK_TAG_COLOR_CLASSES,
  type CollaborativeAssignee,
  type TaskCategoryItem,
  type TaskChecklistItem,
  type TaskItem,
  type TaskRecurrence,
  type TaskRecurrenceType,
  type TaskTagColor,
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
import { ProgressRing } from "@/components/ui/ProgressRing";

type AgendaViewMode = "today" | "week" | "month";

const TAG_COLORS: TaskTagColor[] = [
  "lime",
  "purple",
  "emerald",
  "sky",
  "amber",
  "rose",
  "slate",
];

const RECURRENCE_OPTIONS: { value: TaskRecurrenceType; label: string }[] = [
  { value: "none", label: "Nunca" },
  { value: "daily", label: "Diariamente" },
  { value: "weekdays", label: "Segunda a sexta" },
  { value: "weekly", label: "Semanal" },
  { value: "monthly", label: "Mensalmente" },
];

const WEEKDAY_PILLS = [
  { day: 0, short: "D", full: "Domingo" },
  { day: 1, short: "S", full: "Segunda" },
  { day: 2, short: "T", full: "Terça" },
  { day: 3, short: "Q", full: "Quarta" },
  { day: 4, short: "Q", full: "Quinta" },
  { day: 5, short: "S", full: "Sexta" },
  { day: 6, short: "S", full: "Sábado" },
];

const CALENDAR_WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const JS_WEEKDAY_SHORT_PT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function formatUpcomingRelativeLabel(
  dateKey: string,
  tomorrowKey: string
): string {
  if (dateKey === tomorrowKey) return "Amanhã";
  const d = parseDateKey(dateKey);
  return `${JS_WEEKDAY_SHORT_PT[d.getDay()]} ${d.getDate()}`;
}

interface TaskModalPayload {
  title: string;
  description?: string;
  category: string;
  startDate?: string;
  dateKey: string;
  time?: string;
  checklist: TaskChecklistItem[];
  recurrence: TaskRecurrence;
  assignees?: CollaborativeAssignee[];
}

function TaskTrelloModalContent({
  formId,
  task,
  initialDateKey,
  initialCategory,
  categories,
  isCollaborativeSpace,
  participants,
  readOnly = false,
  onFormInvalid,
  onClose,
  onSave,
}: {
  formId: string;
  task: TaskItem | null;
  initialDateKey: string;
  initialCategory: string;
  categories: TaskCategoryItem[];
  isCollaborativeSpace: boolean;
  participants: WorkspaceParticipant[];
  readOnly?: boolean;
  onFormInvalid?: () => void;
  onClose: () => void;
  onSave: (payload: TaskModalPayload) => void;
}) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [category, setCategory] = useState(task?.category ?? initialCategory);
  const [startDate, setStartDate] = useState(
    task ? (task.startDate ?? task.dateKey) : initialDateKey
  );
  const [dateKey, setDateKey] = useState(task ? task.dateKey : initialDateKey);
  const [time, setTime] = useState(task?.time ?? "");
  const [checklist, setChecklist] = useState<TaskChecklistItem[]>(() =>
    (task?.checklist ?? []).map((c) => ({ ...c }))
  );
  const [checkDraft, setCheckDraft] = useState("");
  const [recurrenceType, setRecurrenceType] = useState<TaskRecurrenceType>(
    task?.recurrence?.type ?? "none"
  );
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(
    task?.recurrence?.daysOfWeek ?? [1, 3, 5]
  );
  const [assignees, setAssignees] = useState<CollaborativeAssignee[]>(() =>
    (task?.assignees ?? []).map((a) => ({ ...a }))
  );

  const doneCount = checklist.filter((c) => c.done).length;
  const checkPct =
    checklist.length > 0
      ? Math.round((doneCount / checklist.length) * 100)
      : 0;

  const handleAddChecklistItem = () => {
    if (readOnly) return;
    const clean = checkDraft.trim();
    if (!clean) return;
    setChecklist((prev) => [
      ...prev,
      {
        id: `tc-${Date.now().toString(36)}-${prev.length}`,
        text: clean,
        done: false,
      },
    ]);
    setCheckDraft("");
  };

  const toggleWeekday = (day: number) => {
    if (readOnly) return;
    setDaysOfWeek((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day].sort((a, b) => a - b)
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const clean = title.trim();
    if (!clean) return;
    const cleanDate = dateKey.trim();
    onSave({
      title: clean,
      description: description.trim() || undefined,
      category,
      startDate: startDate.trim() || (cleanDate || undefined),
      dateKey: cleanDate,
      time: time.trim() || undefined,
      checklist,
      recurrence:
        recurrenceType === "weekly"
          ? { type: "weekly", daysOfWeek }
          : { type: recurrenceType },
      assignees: isCollaborativeSpace ? assignees : task?.assignees,
    });
    onClose();
  };

  return (
    <form
      id={formId}
      onSubmit={handleSubmit}
      onInvalid={() => onFormInvalid?.()}
      className="space-y-5"
    >
      {/* Title */}
      <div>
        <label
          htmlFor="trello-task-title"
          className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Título da tarefa
        </label>
        <input
          id="trello-task-title"
          type="text"
          required
          disabled={readOnly}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="O que precisa ser entregue?"
          className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm font-semibold disabled:opacity-75"
        />
      </div>

      {/* Description */}
      <div>
        <label
          htmlFor="trello-task-desc"
          className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Descrição detalhada
        </label>
        <textarea
          id="trello-task-desc"
          rows={3}
          disabled={readOnly}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Adicione contexto, links de referência ou notas importantes..."
          className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm resize-y disabled:opacity-75"
        />
      </div>

      {/* Category Tags */}
      <div>
        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
          Etiqueta / Categoria
        </label>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {categories.map((cat) => {
            const active = category === cat.id;
            const style = TASK_TAG_COLOR_CLASSES[cat.color];
            return (
              <button
                key={cat.id}
                type="button"
                disabled={readOnly}
                onClick={() => setCategory(cat.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                  readOnly ? "cursor-default" : "cursor-pointer"
                } ${
                  active
                    ? style.badge
                    : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                <span>{cat.name}</span>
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

      {/* Dates & Time */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label
            htmlFor="trello-task-start"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            {recurrenceType !== "none"
              ? "Início da recorrência"
              : "Data de início"}
          </label>
          <input
            id="trello-task-start"
            type="date"
            disabled={readOnly}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="cl-input w-full rounded-xl px-3 py-2 text-xs tabular-nums disabled:opacity-75"
          />
        </div>

        <div>
          <label
            htmlFor="trello-task-due"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Data de entrega
          </label>
          <input
            id="trello-task-due"
            type="date"
            disabled={readOnly}
            value={dateKey}
            onChange={(e) => setDateKey(e.target.value)}
            className="cl-input w-full rounded-xl px-3 py-2 text-xs tabular-nums disabled:opacity-75"
          />
        </div>

        <div>
          <label
            htmlFor="trello-task-time"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Horário
          </label>
          <input
            id="trello-task-time"
            type="time"
            disabled={readOnly}
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="cl-input w-full rounded-xl px-3 py-2 text-xs tabular-nums disabled:opacity-75"
          />
        </div>
      </div>

      {/* Recurrence */}
      <div className="space-y-2.5 pt-2 border-t border-[var(--border-glass)]">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Repeat className="h-3.5 w-3.5 text-[var(--accent-purple-text)]" />
          <span>Recorrência</span>
        </div>

        <GlassSelect
          value={recurrenceType}
          onChange={(val) => setRecurrenceType(val as TaskRecurrenceType)}
          ariaLabel="Frequência de recorrência"
          disabled={readOnly}
          options={RECURRENCE_OPTIONS}
        />

        {recurrenceType === "weekly" && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {WEEKDAY_PILLS.map((wp) => {
              const selected = daysOfWeek.includes(wp.day);
              return (
                <button
                  key={wp.day}
                  type="button"
                  disabled={readOnly}
                  title={wp.full}
                  aria-label={wp.full}
                  aria-pressed={selected}
                  onClick={() => toggleWeekday(wp.day)}
                  className={`flex h-9 w-9 items-center justify-center rounded-full border font-display text-xs font-bold transition-colors ${
                    readOnly ? "cursor-default" : "cursor-pointer"
                  } ${
                    selected
                      ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                      : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {wp.short}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Internal Checklist */}
      <div className="space-y-2.5 pt-2 border-t border-[var(--border-glass)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <CheckSquare className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
            <span>Checklist interna</span>
          </div>
          {checklist.length > 0 && (
            <span className="text-xs font-semibold text-[var(--accent-lime-text)] tabular-nums">
              {doneCount}/{checklist.length} ({checkPct}%)
            </span>
          )}
        </div>

        {checklist.length > 0 && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
            <motion.div
              className="h-full rounded-full bg-[var(--accent-lime-fill)]"
              initial={false}
              animate={{ width: `${checkPct}%` }}
              transition={{ type: "spring", stiffness: 240, damping: 26 }}
            />
          </div>
        )}

        <div className="space-y-1.5 max-h-40 overflow-y-auto">
          {checklist.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 py-1.5"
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
                className={`flex flex-1 min-w-0 items-center gap-2 py-1 text-left ${
                  readOnly ? "cursor-default" : "cursor-pointer"
                }`}
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    item.done
                      ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                      : "border-[var(--border-strong)]"
                  }`}
                >
                  {item.done && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
                <span
                  className={`text-xs truncate ${
                    item.done
                      ? "line-through text-[var(--text-secondary)]"
                      : "text-[var(--text-primary)]"
                  }`}
                >
                  {item.text}
                </span>
              </button>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() =>
                    setChecklist((prev) => prev.filter((c) => c.id !== item.id))
                  }
                  aria-label={`Remover item ${item.text}`}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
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
                  handleAddChecklistItem();
                }
              }}
              placeholder="+ Adicionar subtarefa..."
              className="cl-input flex-1 rounded-xl px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={handleAddChecklistItem}
              aria-label="Adicionar subtarefa"
              className="inline-flex items-center gap-1 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--accent-lime-text)]" />
              <span>Adicionar</span>
            </button>
          </div>
        )}
      </div>
    </form>
  );
}

function TagsManagerContent() {
  const {
    state,
    addTaskCategory,
    updateTaskCategory,
    deleteTaskCategory,
  } = useCreativeLife();

  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState<TaskTagColor>("purple");

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTagName.trim();
    if (!clean) return;
    addTaskCategory({ name: clean, color: newTagColor });
    setNewTagName("");
  };

  return (
    <div className="space-y-5 pb-2 overflow-x-hidden">
      <div className="space-y-2">
        {state.taskCategories.map((cat) => (
          <div
            key={cat.id}
            className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-2.5"
          >
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <input
                type="text"
                value={cat.name}
                onChange={(e) =>
                  updateTaskCategory(cat.id, { name: e.target.value })
                }
                aria-label={`Renomear etiqueta ${cat.name}`}
                className="cl-input flex-1 min-w-0 rounded-lg px-2.5 py-1.5 text-xs font-medium"
              />
              <button
                type="button"
                disabled={state.taskCategories.length <= 1}
                onClick={() => deleteTaskCategory(cat.id)}
                aria-label={`Excluir etiqueta ${cat.name}`}
                className="sm:hidden flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
              <div className="flex flex-wrap items-center gap-1">
                {TAG_COLORS.map((c) => {
                  const active = cat.color === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => updateTaskCategory(cat.id, { color: c })}
                      aria-label={`Cor ${c} para ${cat.name}`}
                      className={`flex h-6 w-6 items-center justify-center rounded-full border transition-transform cursor-pointer ${
                        active
                          ? "border-[var(--text-primary)] scale-110"
                          : "border-transparent opacity-70 hover:opacity-100"
                      }`}
                    >
                      <span
                        className={`h-3.5 w-3.5 rounded-full ${TASK_TAG_COLOR_CLASSES[c].dot}`}
                      />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={state.taskCategories.length <= 1}
                onClick={() => deleteTaskCategory(cat.id)}
                aria-label={`Excluir etiqueta ${cat.name}`}
                className="hidden sm:flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* 2-row Criar nova etiqueta form */}
      <form
        onSubmit={handleAddTag}
        className="rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3.5 space-y-3 overflow-x-hidden"
      >
        <p className="text-xs font-semibold text-[var(--text-primary)]">
          Criar nova etiqueta
        </p>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
            placeholder="Ex.: Projeto X, Casa, Reuniões..."
            className="cl-input flex-1 min-w-0 rounded-xl px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-full bg-[#B8FF00] px-4 py-2 font-display text-xs font-bold text-[#09090B] cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Criar</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[var(--text-secondary)]">Cor:</span>
          {TAG_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setNewTagColor(c)}
              aria-label={`Selecionar cor ${c}`}
              className={`flex h-7 w-7 items-center justify-center rounded-full border transition-transform cursor-pointer ${
                newTagColor === c
                  ? "border-[var(--text-primary)] scale-110"
                  : "border-transparent opacity-70 hover:opacity-100"
              }`}
            >
              <span
                className={`h-4 w-4 rounded-full ${TASK_TAG_COLOR_CLASSES[c].dot}`}
              />
            </button>
          ))}
        </div>
      </form>
    </div>
  );
}

export function WeekModule() {
  const { user } = useAuth();
  const {
    state,
    todayKey,
    currentDate,
    isCollaborativeSpace,
    getParticipantsForModule,
    activityEntries,
    isReadOnly,
    addTask,
    updateTask,
    toggleTask,
    addTaskComment,
    deleteTask,
  } = useCreativeLife();

  const currentUserId = user?.id ?? null;

  const [view, setView] = useState<AgendaViewMode>("today");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("all");
  const [personFilterMode, setPersonFilterMode] = useState<
    "assigned" | "activity"
  >("assigned");
  const [mobileModalTab, setMobileModalTab] = useState<"details" | "activity">(
    "details"
  );

  // Backlog quick-add state (Semana view)
  const [inboxTitle, setInboxTitle] = useState("");
  const [inboxCategory, setInboxCategory] = useState<string>(
    () => state.taskCategories[0]?.id ?? "foco"
  );

  // Unified Task Modal (create & edit) + Tags manager modal
  const [taskModalState, setTaskModalState] = useState<
    | { mode: "create"; initialDateKey: string }
    | { mode: "edit"; taskId: string }
    | null
  >(null);
  const [tagsModalOpen, setTagsModalOpen] = useState(false);

  // Month Calendar state
  const [monthCursor, setMonthCursor] = useState(() => ({
    year: currentDate ? currentDate.getFullYear() : 2026,
    month: currentDate ? currentDate.getMonth() : 0,
  }));
  const [selectedMonthDay, setSelectedMonthDay] = useState<string>(todayKey);

  const categoryMap = useMemo(
    () => new Map(state.taskCategories.map((c) => [c.id, c])),
    [state.taskCategories]
  );

  const weekParticipants = useMemo(
    () => (isCollaborativeSpace ? getParticipantsForModule("week") : []),
    [isCollaborativeSpace, getParticipantsForModule]
  );

  const resolvedTagFilter =
    tagFilter === "all" || categoryMap.has(tagFilter) ? tagFilter : "all";

  const resolvedAssigneeFilter = useMemo(() => {
    if (!isCollaborativeSpace) return "all";
    if (assigneeFilter === "all" || assigneeFilter === "mine") {
      return assigneeFilter;
    }
    return weekParticipants.some((p) => p.id === assigneeFilter)
      ? assigneeFilter
      : "all";
  }, [isCollaborativeSpace, assigneeFilter, weekParticipants]);

  const hasActiveFilter =
    resolvedTagFilter !== "all" || resolvedAssigneeFilter !== "all";

  const clearAllFilters = () => {
    setTagFilter("all");
    setAssigneeFilter("all");
    setPersonFilterMode("assigned");
  };

  const selectedPersonActorId =
    resolvedAssigneeFilter === "mine"
      ? currentUserId
      : resolvedAssigneeFilter !== "all"
        ? resolvedAssigneeFilter
        : null;

  const selectedPersonActorName = useMemo(() => {
    if (!selectedPersonActorId) return null;
    return (
      weekParticipants.find((p) => p.id === selectedPersonActorId)?.name ?? null
    );
  }, [selectedPersonActorId, weekParticipants]);

  const categorySelectOptions = useMemo(
    () =>
      state.taskCategories.map((c) => ({
        value: c.id,
        label: c.name,
        swatchClass: TASK_TAG_COLOR_CLASSES[c.color].dot,
      })),
    [state.taskCategories]
  );

  const resolvedInboxCategory = categoryMap.has(inboxCategory)
    ? inboxCategory
    : state.taskCategories[0]?.id ?? "foco";

  const defaultCreateCategory =
    resolvedTagFilter !== "all"
      ? resolvedTagFilter
      : state.taskCategories[0]?.id ?? "foco";

  const weekDays = useMemo(
    () => (currentDate ? getWeekDays(currentDate) : []),
    [currentDate]
  );

  const weekDayMoveOptions = useMemo(
    () =>
      weekDays.map((day) => ({
        value: day.dateKey,
        label: `${day.shortLabel} ${day.dayNumber}${day.isToday ? " (Hoje)" : ""}`,
      })),
    [weekDays]
  );

  // All tasks filtered by active tag + collaborator filters
  const tagFilteredTasks = useMemo(() => {
    return state.tasks.filter((t) => {
      if (resolvedTagFilter !== "all" && t.category !== resolvedTagFilter) {
        return false;
      }
      if (selectedPersonActorId) {
        if (personFilterMode === "activity") {
          return matchesActorActivity(
            t,
            selectedPersonActorId,
            selectedPersonActorName,
            activityEntries
          );
        }
        return Boolean(
          t.assignees?.some((a) => a.id === selectedPersonActorId)
        );
      }
      return true;
    });
  }, [
    state.tasks,
    resolvedTagFilter,
    selectedPersonActorId,
    selectedPersonActorName,
    personFilterMode,
    activityEntries,
  ]);

  // All tasks occurring today (unfiltered for ProgressRing)
  const allTodayTasks = useMemo(
    () =>
      state.tasks
        .filter((t) => doesTaskOccurOnDate(t, todayKey))
        .sort((a, b) => {
          const aDone = isTaskCompletedOnDate(a, todayKey);
          const bDone = isTaskCompletedOnDate(b, todayKey);
          if (aDone !== bDone) return aDone ? 1 : -1;
          return (a.time ?? "99:99").localeCompare(b.time ?? "99:99");
        }),
    [state.tasks, todayKey]
  );

  const todayTasks = useMemo(() => {
    return allTodayTasks.filter((t) => {
      if (resolvedTagFilter !== "all" && t.category !== resolvedTagFilter) {
        return false;
      }
      if (selectedPersonActorId) {
        if (personFilterMode === "activity") {
          return matchesActorActivity(
            t,
            selectedPersonActorId,
            selectedPersonActorName,
            activityEntries
          );
        }
        return Boolean(
          t.assignees?.some((a) => a.id === selectedPersonActorId)
        );
      }
      return true;
    });
  }, [
    allTodayTasks,
    resolvedTagFilter,
    selectedPersonActorId,
    selectedPersonActorName,
    personFilterMode,
    activityEntries,
  ]);

  const tomorrowKey = useMemo(() => addDays(todayKey, 1), [todayKey]);

  // Next up to 5 upcoming pending deliveries starting from tomorrow (single occurrence per recurring task)
  const upcomingDeliveries = useMemo(() => {
    const items: { task: TaskItem; dateKey: string }[] = [];

    for (const task of tagFilteredTasks) {
      if (!task.dateKey || task.dateKey.trim() === "") continue;

      const isRecurring = task.recurrence && task.recurrence.type !== "none";
      if (!isRecurring) {
        if (!task.completed && task.dateKey > todayKey) {
          items.push({ task, dateKey: task.dateKey });
        }
        continue;
      }

      for (let offset = 1; offset <= 30; offset++) {
        const candKey = addDays(todayKey, offset);
        if (
          doesTaskOccurOnDate(task, candKey) &&
          !isTaskCompletedOnDate(task, candKey)
        ) {
          items.push({ task, dateKey: candKey });
          break;
        }
      }
    }

    return items
      .sort((a, b) => {
        const dateCmp = a.dateKey.localeCompare(b.dateKey);
        if (dateCmp !== 0) return dateCmp;
        return (a.task.time ?? "99:99").localeCompare(b.task.time ?? "99:99");
      })
      .slice(0, 5);
  }, [tagFilteredTasks, todayKey]);

  const completedToday = allTodayTasks.filter((t) =>
    isTaskCompletedOnDate(t, todayKey)
  ).length;
  const todayPct =
    allTodayTasks.length > 0
      ? Math.round((completedToday / allTodayTasks.length) * 100)
      : 0;

  // Undated Inbox tasks (filtered by active tag)
  const inboxTasks = useMemo(
    () =>
      tagFilteredTasks
        .filter((t) => !t.dateKey || t.dateKey.trim() === "")
        .sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          return b.createdAt.localeCompare(a.createdAt);
        }),
    [tagFilteredTasks]
  );

  // Weekly summary count (total & completed across current week's 7 days)
  const weekSummary = useMemo(() => {
    let total = 0;
    let completed = 0;
    for (const day of weekDays) {
      for (const task of tagFilteredTasks) {
        if (doesTaskOccurOnDate(task, day.dateKey)) {
          total += 1;
          if (isTaskCompletedOnDate(task, day.dateKey)) {
            completed += 1;
          }
        }
      }
    }
    return { total, completed };
  }, [weekDays, tagFilteredTasks]);

  const weekRangeLabel = useMemo(() => {
    if (weekDays.length < 7) return "";
    return `${formatShortPtBrDate(weekDays[0].dateKey)} a ${formatShortPtBrDate(weekDays[6].dateKey)}`;
  }, [weekDays]);

  // Month view cells & selected day tasks
  const monthCells = useMemo(
    () => getMonthCalendarDays(monthCursor.year, monthCursor.month, todayKey),
    [monthCursor.year, monthCursor.month, todayKey]
  );

  const selectedDayTasks = useMemo(
    () =>
      tagFilteredTasks
        .filter((t) => doesTaskOccurOnDate(t, selectedMonthDay))
        .sort((a, b) => (a.time ?? "99:99").localeCompare(b.time ?? "99:99")),
    [tagFilteredTasks, selectedMonthDay]
  );

  const editingTask = useMemo(
    () =>
      taskModalState?.mode === "edit"
        ? (state.tasks.find((t) => t.id === taskModalState.taskId) ?? null)
        : null,
    [state.tasks, taskModalState]
  );

  const isTaskModalOpen =
    taskModalState !== null &&
    (taskModalState.mode === "create" || Boolean(editingTask));

  const openCreateTaskModal = (dateKey?: string) => {
    if (isReadOnly) return;
    setMobileModalTab("details");
    setTaskModalState({
      mode: "create",
      initialDateKey: dateKey ?? (view === "month" ? selectedMonthDay : todayKey),
    });
  };

  const openEditTaskModal = (taskId: string) => {
    setMobileModalTab("details");
    setTaskModalState({ mode: "edit", taskId });
  };

  const handleAddInboxTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const clean = inboxTitle.trim();
    if (!clean) return;
    addTask({
      title: clean,
      dateKey: "",
      category:
        resolvedTagFilter !== "all"
          ? resolvedTagFilter
          : resolvedInboxCategory,
    });
    setInboxTitle("");
  };

  const shiftMonth = (delta: number) => {
    setMonthCursor((prev) => {
      const nextDate = new Date(prev.year, prev.month + delta, 1, 12, 0, 0);
      return { year: nextDate.getFullYear(), month: nextDate.getMonth() };
    });
  };

  const getCategoryMeta = (catId: string) => {
    const found = categoryMap.get(catId);
    if (found) {
      return {
        name: found.name,
        dot: TASK_TAG_COLOR_CLASSES[found.color].dot,
        badge: TASK_TAG_COLOR_CLASSES[found.color].badge,
      };
    }
    return {
      name: catId,
      dot: "bg-[var(--accent-lime-fill)]",
      badge: TASK_TAG_COLOR_CLASSES.slate.badge,
    };
  };

  return (
    <div className="space-y-5">
      {/* Header + Tags Manager + 3-way Segmented Switch */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[var(--accent-purple-text)]">
            Organizador de foco, semana e mês
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {view === "today"
              ? "Agenda: Foco de Hoje"
              : view === "week"
                ? "Agenda da Semana"
                : "Agenda Mensal"}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)] capitalize">
            {view === "today" && currentDate
              ? formatPtBrDate(currentDate)
              : view === "week"
                ? weekRangeLabel
                : formatMonthYearPtBr(monthCursor.year, monthCursor.month)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isReadOnly && (
            <>
              <button
                type="button"
                onClick={() => openCreateTaskModal()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#B8FF00] px-4 py-2 font-display text-xs font-bold text-[#09090B] transition-transform hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Nova tarefa</span>
              </button>

              <button
                type="button"
                onClick={() => setTagsModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass)] backdrop-blur-xl px-3.5 py-2 font-display text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-purple-border)] cursor-pointer"
              >
                <Tag className="h-3.5 w-3.5 text-[var(--accent-purple-text)]" />
                <span>Etiquetas</span>
              </button>
            </>
          )}

          <div
            role="tablist"
            aria-label="Modo de visualização da Agenda"
            className="inline-flex rounded-full bg-[var(--surface-glass)] border border-[var(--border-glass)] p-1"
          >
            {(
              [
                { id: "today", label: "Hoje" },
                { id: "week", label: "Semana" },
                { id: "month", label: "Mês" },
              ] as const
            ).map((tab) => {
              const active = view === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setView(tab.id)}
                  className={`relative rounded-full px-4 sm:px-5 py-2 font-display text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? "text-[#09090B]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="agendaViewSwitch"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute inset-0 rounded-full bg-[#B8FF00]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Unified Tag Filter Bar across Hoje, Semana & Mês */}
      <section
        aria-label="Filtrar tarefas por etiqueta"
        className="space-y-2"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTagFilter("all")}
            aria-pressed={resolvedTagFilter === "all"}
            className={`rounded-full border px-3.5 py-1.5 font-display text-xs font-semibold transition-colors cursor-pointer ${
              resolvedTagFilter === "all"
                ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Todas
          </button>

          {state.taskCategories.map((cat) => {
            const active = resolvedTagFilter === cat.id;
            const style = TASK_TAG_COLOR_CLASSES[cat.color];
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setTagFilter(active ? "all" : cat.id)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-display text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? style.badge
                    : "border-[var(--border-glass)] bg-[var(--surface-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span className={`h-2 w-2 rounded-full shrink-0 ${style.dot}`} />
                <span>{cat.name}</span>
              </button>
            );
          })}
        </div>

        {/* Collaborative Person Filter Bar (ONLY when isCollaborativeSpace) */}
        {isCollaborativeSpace && weekParticipants.length > 0 && (
          <div
            aria-label="Filtrar tarefas por colaborador"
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

            {weekParticipants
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
      </section>

      <AnimatePresence mode="wait">
        {view === "today" && (
          <motion.div
            key="today-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5"
          >
            {/* Left / Main: Today Task List */}
            <div className="lg:col-span-8">
              <GlassCard padding="md">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                      Lista do dia
                    </h2>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {isReadOnly
                        ? "Clique em uma tarefa para ver detalhes, responsáveis e histórico."
                        : "Clique em uma tarefa para abrir descrição, checklist e recorrência."}
                    </p>
                  </div>
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {
                      todayTasks.filter((t) =>
                        isTaskCompletedOnDate(t, todayKey)
                      ).length
                    }{" "}
                    de {todayTasks.length} concluídas
                  </span>
                </div>

                {todayTasks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--border-glass)] bg-[var(--surface-subtle)] px-4 py-10 text-center">
                    <Sparkles className="mx-auto h-6 w-6 text-[var(--accent-lime-text)]" />
                    <p className="mt-2.5 text-sm font-medium text-[var(--text-primary)]">
                      {hasActiveFilter
                        ? "Nenhuma tarefa de hoje neste filtro."
                        : "Dia limpo e pronto para planejar"}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {hasActiveFilter
                        ? "Limpe o filtro para visualizar todas as tarefas do dia."
                        : "Use + Nova tarefa no topo para planejar de 3 a 5 entregas essenciais."}
                    </p>
                    {hasActiveFilter && (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="mt-3 rounded-full border border-[var(--border-strong)] bg-[var(--surface-hover)] px-4 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lime-border)] cursor-pointer"
                      >
                        Limpar filtro
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {todayTasks.map((task) => {
                      const done = isTaskCompletedOnDate(task, todayKey);
                      const catMeta = getCategoryMeta(task.category);
                      const checkTotal = task.checklist?.length ?? 0;
                      const checkDone =
                        task.checklist?.filter((c) => c.done).length ?? 0;
                      const isRecurring =
                        task.recurrence && task.recurrence.type !== "none";

                      return (
                        <motion.div
                          key={task.id}
                          layout
                          className={`group flex items-center gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                            done
                              ? "border-[var(--border-glass)] bg-transparent opacity-75"
                              : "border-[var(--border-glass)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]"
                          }`}
                        >
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => toggleTask(task.id, todayKey)}
                            aria-label={
                              done
                                ? `Desmarcar tarefa ${task.title}`
                                : `Concluir tarefa ${task.title}`
                            }
                            className={`flex h-9 w-9 -ml-1.5 shrink-0 items-center justify-center rounded-lg ${
                              isReadOnly
                                ? "cursor-default opacity-80"
                                : "hover:bg-[var(--surface-hover)] cursor-pointer"
                            }`}
                          >
                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
                                done
                                  ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                                  : "border-[var(--border-strong)] hover:border-[var(--accent-lime-border)]"
                              }`}
                            >
                              {done && (
                                <Check className="h-3.5 w-3.5 stroke-[3]" />
                              )}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditTaskModal(task.id)}
                            className="flex-1 min-w-0 py-1 text-left cursor-pointer"
                          >
                            <p
                              className={`text-sm truncate ${
                                done
                                  ? "line-through text-[var(--text-secondary)]"
                                  : "font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-lime-text)] transition-colors"
                              }`}
                            >
                              {task.title}
                            </p>
                            {(checkTotal > 0 ||
                              isRecurring ||
                              (!isRecurring &&
                                task.startDate &&
                                task.startDate !== task.dateKey) ||
                              (isCollaborativeSpace &&
                                Boolean(task.updatedByName))) && (
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)] tabular-nums">
                                {checkTotal > 0 && (
                                  <span className="inline-flex items-center gap-1">
                                    <CheckSquare className="h-3 w-3" />
                                    {checkDone}/{checkTotal}
                                  </span>
                                )}
                                {isRecurring && (
                                  <span className="inline-flex items-center gap-1 text-[var(--accent-purple-text)]">
                                    <Repeat className="h-3 w-3" />
                                    Recorrente
                                  </span>
                                )}
                                {!isRecurring &&
                                  task.startDate &&
                                  task.startDate !== task.dateKey && (
                                    <span>
                                      {formatShortPtBrDate(task.startDate)} -{" "}
                                      {formatShortPtBrDate(task.dateKey)}
                                    </span>
                                  )}
                                {isCollaborativeSpace && task.updatedByName && (
                                  <span className="text-[10px] text-[var(--text-secondary)]">
                                    Editado por {task.updatedByName}
                                  </span>
                                )}
                              </div>
                            )}
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {isCollaborativeSpace && (
                              <span className="hidden sm:inline-flex">
                                <AssigneeBadges
                                  assignees={task.assignees}
                                  maxVisible={2}
                                  compact
                                />
                              </span>
                            )}
                            {task.time && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-hover)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)] tabular-nums">
                                <Clock className="h-3 w-3 text-[var(--accent-lime-text)]" />
                                {task.time}
                              </span>
                            )}
                            <span
                              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${catMeta.badge}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${catMeta.dot}`}
                              />
                              {catMeta.name}
                            </span>
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() => deleteTask(task.id)}
                                aria-label={`Excluir tarefa ${task.title}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 transition-all cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </GlassCard>
            </div>

            {/* Right: Circular Progress Ring + Focus Timer (Pomodoro) */}
            <div className="lg:col-span-4 space-y-4">
              <GlassCard
                padding="md"
                className="flex flex-col items-center text-center"
              >
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Progresso do dia
                </p>
                <div className="mt-4">
                  <ProgressRing
                    value={todayPct}
                    size={136}
                    strokeWidth={11}
                    sublabel={`${completedToday}/${allTodayTasks.length} feitas`}
                  />
                </div>
                <p className="mt-4 text-xs text-[var(--text-secondary)] max-w-[220px]">
                  {todayPct === 100 && allTodayTasks.length > 0
                    ? "Dia fechado com 100% de execução. Excelente consistência."
                    : allTodayTasks.length === 0
                      ? "Adicione suas entregas prioritárias para ativar o ring."
                      : "Conclua uma tarefa de cada vez para avançar o anel de foco."}
                </p>
              </GlassCard>

              {/* Próximas entregas (up to 5 future tasks starting tomorrow) */}
              <GlassCard padding="md">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]">
                      <CalendarDays className="h-4 w-4" />
                    </span>
                    <div>
                      <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                        Próximas entregas
                      </h3>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        A partir de amanhã
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                    {upcomingDeliveries.length}
                  </span>
                </div>

                <div className="mt-4">
                  {upcomingDeliveries.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3.5 py-6 text-center space-y-2.5">
                      <p className="text-xs text-[var(--text-secondary)]">
                        {hasActiveFilter
                          ? "Nenhuma entrega futura neste filtro."
                          : "Nenhuma entrega futura agendada."}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setView("week")}
                          className="rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-3.5 py-1.5 font-display text-[11px] font-bold text-[var(--text-primary)] hover:bg-[#B8FF00] hover:text-[#09090B] transition-colors cursor-pointer"
                        >
                          Abrir Semana
                        </button>
                        {hasActiveFilter && (
                          <button
                            type="button"
                            onClick={clearAllFilters}
                            className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-hover)] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
                          >
                            Limpar filtro
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {upcomingDeliveries.map(({ task, dateKey }) => {
                        const catMeta = getCategoryMeta(task.category);
                        const relLabel = formatUpcomingRelativeLabel(
                          dateKey,
                          tomorrowKey
                        );
                        const isTomorrow = dateKey === tomorrowKey;

                        return (
                          <button
                            key={`${task.id}-${dateKey}`}
                            type="button"
                            onClick={() => openEditTaskModal(task.id)}
                            className="w-full text-left rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3.5 transition-colors hover:border-[var(--border-strong)] cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs tabular-nums min-w-0">
                                <span
                                  className={`font-display font-bold ${
                                    isTomorrow
                                      ? "text-[var(--accent-lime-text)]"
                                      : "text-[var(--accent-purple-text)]"
                                  }`}
                                >
                                  {relLabel}
                                </span>
                                {task.time && (
                                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                                    <Clock className="h-3 w-3 shrink-0" />
                                    {task.time}
                                  </span>
                                )}
                              </div>

                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-medium shrink-0 ${catMeta.badge}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${catMeta.dot}`}
                                />
                                {catMeta.name}
                              </span>
                            </div>

                            <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)] line-clamp-2 leading-snug">
                              {task.title}
                            </p>

                            {isCollaborativeSpace &&
                              ((task.assignees && task.assignees.length > 0) ||
                                Boolean(task.updatedByName)) && (
                                <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                                  <AssigneeBadges
                                    assignees={task.assignees}
                                    maxVisible={2}
                                    compact
                                  />
                                  {task.updatedByName && (
                                    <span className="text-[10px] text-[var(--text-secondary)] truncate">
                                      Editado por {task.updatedByName}
                                    </span>
                                  )}
                                </div>
                              )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </GlassCard>
            </div>
          </motion.div>
        )}

        {view === "week" && (
          <motion.div
            key="week-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="space-y-6"
          >
            {/* Clean Week Summary Strip */}
            <GlassCard padding="sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-purple-soft)] border border-[var(--accent-purple-border)] text-[var(--accent-purple-text)]">
                    <CalendarDays className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold text-[var(--text-primary)]">
                      Semana atual ({weekRangeLabel})
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                      {weekSummary.total > 0
                        ? `${weekSummary.completed} de ${weekSummary.total} ${weekSummary.total === 1 ? "tarefa concluída" : "tarefas concluídas"} na semana.`
                        : "Semana livre para planejar suas entregas."}
                    </p>
                  </div>
                </div>

                <span className="rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                  {weekSummary.total}{" "}
                  {weekSummary.total === 1 ? "entrega" : "entregas"}
                </span>
              </div>
            </GlassCard>

            {/* 7 Fluid Day Columns (zero horizontal scroll or clipping on desktop) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {weekDays.map((day) => {
                const dayTasks = tagFilteredTasks
                  .filter((t) => doesTaskOccurOnDate(t, day.dateKey))
                  .sort((a, b) =>
                    (a.time ?? "99:99").localeCompare(b.time ?? "99:99")
                  );
                const doneCount = dayTasks.filter((t) =>
                  isTaskCompletedOnDate(t, day.dateKey)
                ).length;

                return (
                  <div
                    key={day.dateKey}
                    className={`min-w-0 glass-surface rim-light rounded-2xl p-2.5 flex flex-col justify-between min-h-[260px] ${
                      day.isToday
                        ? "border-[var(--accent-lime-border)]"
                        : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-1 pb-2 mb-2 border-b border-[var(--border-glass)]">
                        <div className="flex items-baseline gap-1 min-w-0">
                          <span
                            className={`font-display text-xs font-bold truncate ${
                              day.isToday
                                ? "text-[var(--accent-lime-text)]"
                                : "text-[var(--text-primary)]"
                            }`}
                          >
                            {day.shortLabel}
                          </span>
                          <span className="text-xs text-[var(--text-secondary)] tabular-nums shrink-0">
                            {day.dayNumber}
                          </span>
                        </div>
                        {day.isToday ? (
                          <span className="rounded-full bg-[#B8FF00] px-1.5 py-0.5 font-display text-[10px] font-bold text-[#09090B] shrink-0">
                            Hoje
                          </span>
                        ) : (
                          <span className="text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0">
                            {doneCount}/{dayTasks.length}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1.5 min-w-0">
                        {dayTasks.length === 0 ? (
                          <p className="py-5 text-center text-[11px] text-[var(--text-secondary)]">
                            Livre
                          </p>
                        ) : (
                          dayTasks.map((task) => {
                            const done = isTaskCompletedOnDate(
                              task,
                              day.dateKey
                            );
                            const catMeta = getCategoryMeta(task.category);
                            const isRecurring =
                              task.recurrence &&
                              task.recurrence.type !== "none";
                            return (
                              <div
                                key={`${task.id}-${day.dateKey}`}
                                className={`min-w-0 rounded-xl border p-2 transition-colors ${
                                  done
                                    ? "border-[var(--border-glass)] bg-transparent opacity-70"
                                    : "border-[var(--border-glass)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]"
                                }`}
                              >
                                <div className="flex items-start gap-1 min-w-0">
                                  <button
                                    type="button"
                                    disabled={isReadOnly}
                                    onClick={() =>
                                      toggleTask(task.id, day.dateKey)
                                    }
                                    aria-label={`Alternar ${task.title}`}
                                    className={`flex h-6 w-6 -ml-1 -mt-0.5 shrink-0 items-center justify-center rounded-md ${
                                      isReadOnly
                                        ? "cursor-default opacity-80"
                                        : "hover:bg-[var(--surface-hover)] cursor-pointer"
                                    }`}
                                  >
                                    <span
                                      className={`flex h-4 w-4 items-center justify-center rounded border ${
                                        done
                                          ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                                          : "border-[var(--border-strong)]"
                                      }`}
                                    >
                                      {done && (
                                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                                      )}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditTaskModal(task.id)}
                                    className="min-w-0 flex-1 text-left cursor-pointer"
                                  >
                                    <p
                                      className={`text-xs font-medium leading-snug line-clamp-2 break-words ${
                                        done
                                          ? "line-through text-[var(--text-secondary)]"
                                          : "text-[var(--text-primary)]"
                                      }`}
                                    >
                                      {task.title}
                                    </p>
                                  </button>
                                </div>

                                <div className="mt-1.5 flex items-center justify-between gap-1 pl-0.5 min-w-0">
                                  <div className="flex items-center gap-1 min-w-0">
                                    <span
                                      className={`h-2 w-2 rounded-full shrink-0 ${catMeta.dot}`}
                                      title={catMeta.name}
                                    />
                                    {task.time ? (
                                      <span className="text-[10px] font-medium text-[var(--text-secondary)] tabular-nums truncate">
                                        {task.time}
                                      </span>
                                    ) : (
                                      <span className="text-[10px] text-[var(--text-secondary)] truncate">
                                        {catMeta.name}
                                      </span>
                                    )}
                                  </div>
                                  {isRecurring && (
                                    <Repeat className="h-3 w-3 shrink-0 text-[var(--accent-purple-text)]" />
                                  )}
                                </div>
                                {isCollaborativeSpace &&
                                  task.assignees &&
                                  task.assignees.length > 0 && (
                                    <div className="mt-1.5 pl-0.5">
                                      <AssigneeBadges
                                        assignees={task.assignees}
                                        maxVisible={2}
                                        compact
                                      />
                                    </div>
                                  )}
                                {isCollaborativeSpace && task.updatedByName && (
                                  <p className="mt-1 truncate pl-0.5 text-[10px] text-[var(--text-secondary)]">
                                    Editado por {task.updatedByName}
                                  </p>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Column Footer: "+ Adicionar" opens unified Nova tarefa modal pre-filled with day.dateKey */}
                    {!isReadOnly && (
                      <div className="mt-3 pt-2 border-t border-[var(--border-glass)] min-w-0">
                        <button
                          type="button"
                          onClick={() => openCreateTaskModal(day.dateKey)}
                          className="w-full min-w-0 inline-flex items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--border-glass)] px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent-lime-border)] hover:text-[var(--accent-lime-text)] transition-colors cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">Adicionar</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Backlog */}
            <GlassCard padding="none" className="p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]">
                    <Inbox className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                      Backlog
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)] max-w-2xl">
                      Sua lista de espera da semana: salve aqui tarefas que
                      ainda não têm dia marcado e encaixe na agenda em 1 clique
                      quando decidir.
                    </p>
                  </div>
                </div>
                {(() => {
                  const backlogCount = inboxTasks.filter(
                    (t) => !t.completed
                  ).length;
                  return (
                    <span className="self-start rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
                      {backlogCount} {backlogCount === 1 ? "item" : "itens"}
                    </span>
                  );
                })()}
              </div>

              {/* Backlog Quick-add aligned on a single desktop row */}
              {!isReadOnly && (
                <form
                  onSubmit={handleAddInboxTask}
                  className="mt-5 flex flex-col sm:flex-row sm:items-center gap-2.5"
                >
                  <input
                    type="text"
                    value={inboxTitle}
                    onChange={(e) => setInboxTitle(e.target.value)}
                    placeholder="Adicionar tarefa ao backlog..."
                    aria-label="Adicionar tarefa ao backlog"
                    className="cl-input flex-1 min-w-0 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <GlassSelect
                      value={resolvedInboxCategory}
                      onChange={setInboxCategory}
                      ariaLabel="Categoria da tarefa no backlog"
                      size="sm"
                      className="flex-1 sm:w-40"
                      options={categorySelectOptions}
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B8FF00] px-4 py-2.5 font-display text-xs font-bold text-[#09090B] hover:opacity-95 cursor-pointer shrink-0"
                    >
                      <Plus className="h-4 w-4 stroke-[2.5]" />
                      <span>Adicionar</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Backlog Task List (compact empty state) */}
              {inboxTasks.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-[var(--border-glass)] bg-[var(--surface-subtle)] px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
                  <p className="text-xs text-[var(--text-secondary)]">
                    {hasActiveFilter
                      ? "Nenhuma tarefa no backlog neste filtro."
                      : "Nenhuma tarefa no backlog. Tudo o que precisa ser feito já está agendado."}
                  </p>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-hover)] px-3.5 py-1 text-xs font-semibold text-[var(--text-primary)] cursor-pointer shrink-0"
                    >
                      Limpar filtro
                    </button>
                  )}
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  {inboxTasks.map((task) => {
                    const catMeta = getCategoryMeta(task.category);
                    return (
                      <div
                        key={task.id}
                        className={`flex flex-col md:flex-row md:items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
                          task.completed
                            ? "border-[var(--border-glass)] bg-transparent opacity-70"
                            : "border-[var(--border-glass)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => toggleTask(task.id, todayKey)}
                            aria-label={`Alternar tarefa ${task.title}`}
                            className={`flex h-9 w-9 -ml-1.5 shrink-0 items-center justify-center rounded-lg ${
                              isReadOnly
                                ? "cursor-default opacity-80"
                                : "hover:bg-[var(--surface-hover)] cursor-pointer"
                            }`}
                          >
                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                                task.completed
                                  ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                                  : "border-[var(--border-strong)]"
                              }`}
                            >
                              {task.completed && (
                                <Check className="h-3.5 w-3.5 stroke-[3]" />
                              )}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditTaskModal(task.id)}
                            className="min-w-0 flex-1 py-1 text-left cursor-pointer"
                          >
                            <p
                              className={`text-sm truncate ${
                                task.completed
                                  ? "line-through text-[var(--text-secondary)]"
                                  : "font-medium text-[var(--text-primary)] hover:text-[var(--accent-lime-text)] transition-colors"
                              }`}
                            >
                              {task.title}
                            </p>
                            {isCollaborativeSpace && task.updatedByName && (
                              <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                                Editado por {task.updatedByName}
                              </p>
                            )}
                          </button>

                          {isCollaborativeSpace && (
                            <span className="hidden sm:inline-flex shrink-0">
                              <AssigneeBadges
                                assignees={task.assignees}
                                maxVisible={2}
                                compact
                              />
                            </span>
                          )}

                          <span
                            className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium shrink-0 ${catMeta.badge}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${catMeta.dot}`}
                            />
                            {catMeta.name}
                          </span>
                        </div>

                        {!isReadOnly && (
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                updateTask(task.id, {
                                  dateKey: todayKey,
                                  startDate: todayKey,
                                })
                              }
                              className="rounded-full border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-3 py-1.5 font-display text-[11px] font-bold text-[var(--text-primary)] hover:bg-[#B8FF00] hover:text-[#09090B] transition-colors cursor-pointer"
                            >
                              Hoje
                            </button>

                            <GlassSelect
                              value=""
                              onChange={(targetKey) => {
                                if (!targetKey) return;
                                updateTask(task.id, {
                                  dateKey: targetKey,
                                  startDate: targetKey,
                                });
                              }}
                              placeholder="Escolher dia"
                              ariaLabel={`Mover ${task.title} para um dia da semana`}
                              size="sm"
                              className="w-32"
                              options={weekDayMoveOptions}
                            />

                            <button
                              type="button"
                              onClick={() => deleteTask(task.id)}
                              aria-label={`Excluir tarefa ${task.title}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </GlassCard>
          </motion.div>
        )}

        {view === "month" && (
          <motion.div
            key="month-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start"
          >
            {/* Interactive Monthly Calendar */}
            <GlassCard padding="none" className="xl:col-span-8 p-3 sm:p-5">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[var(--accent-purple-text)]" />
                  <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    {formatMonthYearPtBr(monthCursor.year, monthCursor.month)}
                  </h2>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (currentDate) {
                        setMonthCursor({
                          year: currentDate.getFullYear(),
                          month: currentDate.getMonth(),
                        });
                      }
                      setSelectedMonthDay(todayKey);
                    }}
                    className="rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lime-border)] cursor-pointer"
                  >
                    Hoje
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    aria-label="Mês anterior"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    aria-label="Próximo mês"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-2">
                {CALENDAR_WEEKDAYS.map((wd) => (
                  <div
                    key={wd}
                    className="text-center text-[11px] font-semibold text-[var(--text-secondary)] py-1"
                  >
                    {wd}
                  </div>
                ))}
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {monthCells.map((cell) => {
                  const cellTasks = tagFilteredTasks.filter((t) =>
                    doesTaskOccurOnDate(t, cell.dateKey)
                  );
                  const isSelected = selectedMonthDay === cell.dateKey;

                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => setSelectedMonthDay(cell.dateKey)}
                      className={`min-h-[60px] sm:min-h-[82px] rounded-xl border p-1 sm:p-2 text-left flex flex-col justify-between transition-all cursor-pointer ${
                        isSelected
                          ? "border-[#B8FF00] bg-[var(--accent-lime-soft)]"
                          : cell.isToday
                            ? "border-[var(--accent-purple-border)] bg-[var(--accent-purple-soft)]"
                            : cell.inCurrentMonth
                              ? "border-[var(--border-glass)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]"
                              : "border-transparent bg-transparent opacity-40 hover:opacity-75"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`font-display text-xs font-bold tabular-nums ${
                            cell.isToday
                              ? "text-[var(--accent-lime-text)]"
                              : "text-[var(--text-primary)]"
                          }`}
                        >
                          {cell.dayNumber}
                        </span>
                        {cellTasks.length > 0 && (
                          <span className="hidden sm:inline text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums">
                            {cellTasks.length}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap gap-1">
                        {cellTasks.slice(0, 4).map((t) => {
                          const catMeta = getCategoryMeta(t.category);
                          const done = isTaskCompletedOnDate(t, cell.dateKey);
                          return (
                            <span
                              key={`${t.id}-${cell.dateKey}`}
                              className={`h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full ${
                                done
                                  ? "bg-zinc-400/65 dark:bg-zinc-500/50"
                                  : catMeta.dot
                              }`}
                            />
                          );
                        })}
                        {cellTasks.length > 4 && (
                          <span className="text-[9px] text-[var(--text-secondary)] leading-none">
                            +{cellTasks.length - 4}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </GlassCard>

            {/* Selected Day Detail Panel */}
            <GlassCard padding="none" className="xl:col-span-4 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-[var(--accent-purple-text)]">
                    Dia selecionado
                  </p>
                  <h3 className="mt-0.5 font-display text-lg font-bold text-[var(--text-primary)]">
                    {formatShortPtBrDate(selectedMonthDay)}
                  </h3>
                </div>
                <span className="rounded-full bg-[var(--surface-hover)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
                  {selectedDayTasks.length}{" "}
                  {selectedDayTasks.length === 1 ? "tarefa" : "tarefas"}
                </span>
              </div>

              <div className="my-4 border-t border-black/[0.06] dark:border-white/[0.06]" />

              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => openCreateTaskModal(selectedMonthDay)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--accent-lime-border)] bg-[var(--accent-lime-soft)] px-3.5 py-2.5 font-display text-xs font-bold text-[var(--text-primary)] hover:bg-[#B8FF00] hover:text-[#09090B] transition-colors cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>Nova tarefa neste dia</span>
                </button>
              )}

              {selectedDayTasks.length === 0 ? (
                <div className="mt-5 rounded-xl border border-dashed border-[var(--border-glass)] bg-[var(--surface-subtle)] px-4 py-6 text-center">
                  <p className="text-xs text-[var(--text-secondary)]">
                    {hasActiveFilter
                      ? "Nenhuma tarefa neste filtro neste dia."
                      : `Nenhuma tarefa agendada para ${formatShortPtBrDate(selectedMonthDay)}.`}
                  </p>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="mt-2.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-hover)] px-3.5 py-1 text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                    >
                      Limpar filtro
                    </button>
                  )}
                </div>
              ) : (
                <div className="mt-5 space-y-2">
                  {selectedDayTasks.map((task) => {
                    const done = isTaskCompletedOnDate(task, selectedMonthDay);
                    const catMeta = getCategoryMeta(task.category);
                    return (
                      <div
                        key={`${task.id}-${selectedMonthDay}`}
                        className="flex items-center gap-2.5 rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-2.5"
                      >
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => toggleTask(task.id, selectedMonthDay)}
                          aria-label={`Alternar ${task.title}`}
                          className={`flex h-9 w-9 -ml-1.5 shrink-0 items-center justify-center rounded-lg ${
                            isReadOnly
                              ? "cursor-default opacity-80"
                              : "hover:bg-[var(--surface-hover)] cursor-pointer"
                          }`}
                        >
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded border ${
                              done
                                ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                                : "border-[var(--border-strong)]"
                            }`}
                          >
                            {done && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditTaskModal(task.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <p
                            className={`text-xs font-medium truncate ${
                              done
                                ? "line-through text-[var(--text-secondary)]"
                                : "text-[var(--text-primary)]"
                            }`}
                          >
                            {task.title}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${catMeta.dot}`}
                            />
                            <span>{catMeta.name}</span>
                            {task.time && (
                              <span className="tabular-nums">{task.time}</span>
                            )}
                            {isCollaborativeSpace && task.updatedByName && (
                              <span className="text-[var(--text-secondary)]">
                                · Editado por {task.updatedByName}
                              </span>
                            )}
                          </div>
                          {isCollaborativeSpace &&
                            task.assignees &&
                            task.assignees.length > 0 && (
                              <div className="mt-1.5">
                                <AssigneeBadges
                                  assignees={task.assignees}
                                  maxVisible={2}
                                  compact
                                />
                              </div>
                            )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </GlassCard>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Unified Trello-style Task Create / Edit Modal */}
      {(() => {
        const showActivityPanel = Boolean(
          isCollaborativeSpace &&
            taskModalState?.mode === "edit" &&
            editingTask
        );
        const activityEntriesCount = editingTask?.activityHistory?.length ?? 0;

        return (
          <GlassModal
            open={isTaskModalOpen}
            onClose={() => setTaskModalState(null)}
            title={
              taskModalState?.mode === "edit"
                ? "Detalhes da tarefa"
                : "Nova tarefa"
            }
            description={
              isReadOnly
                ? "Visualização em Modo Leitura dos detalhes, responsáveis e histórico."
                : taskModalState?.mode === "edit"
                  ? "Edite descrição, etiqueta, checklist interna, prazos e recorrência."
                  : "Defina título, descrição, etiqueta, checklist interna, prazos e recorrência."
            }
            maxWidthClass={showActivityPanel ? "max-w-4xl" : "max-w-xl"}
            footer={
              isReadOnly ? (
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setTaskModalState(null)}
                    className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-5 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  {taskModalState?.mode === "edit" && editingTask ? (
                    <button
                      type="button"
                      onClick={() => {
                        deleteTask(editingTask.id);
                        setTaskModalState(null);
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
                      onClick={() => setTaskModalState(null)}
                      className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      form="trello-task-form"
                      className="rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-5 py-2 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer"
                    >
                      {taskModalState?.mode === "edit"
                        ? "Salvar alterações"
                        : "Criar tarefa"}
                    </button>
                  </div>
                </div>
              )
            }
          >
            {isTaskModalOpen && taskModalState && (
              showActivityPanel && editingTask ? (
                <div className="space-y-4">
                  {/* Mobile 2-tab switch (CSS-toggled to preserve unsaved form edits) */}
                  <div
                    role="tablist"
                    aria-label="Seções da tarefa"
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
                      <TaskTrelloModalContent
                        key={editingTask.id}
                        formId="trello-task-form"
                        task={editingTask}
                        initialDateKey={todayKey}
                        initialCategory={defaultCreateCategory}
                        categories={state.taskCategories}
                        isCollaborativeSpace={isCollaborativeSpace}
                        participants={weekParticipants}
                        readOnly={isReadOnly}
                        onFormInvalid={() => setMobileModalTab("details")}
                        onClose={() => setTaskModalState(null)}
                        onSave={(payload) => {
                          updateTask(editingTask.id, payload);
                        }}
                      />
                    </div>

                    <div
                      className={
                        mobileModalTab === "activity" ? "block" : "hidden lg:block"
                      }
                    >
                      <ItemActivityPanel
                        key={editingTask.id}
                        entries={editingTask.activityHistory ?? []}
                        onAddComment={(text) =>
                          addTaskComment(editingTask.id, text)
                        }
                        isReadOnly={isReadOnly}
                        emptyHint="Nenhuma atividade registrada nesta tarefa ainda."
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <TaskTrelloModalContent
                  key={
                    taskModalState.mode === "edit"
                      ? taskModalState.taskId
                      : `create-${taskModalState.initialDateKey}`
                  }
                  formId="trello-task-form"
                  task={taskModalState.mode === "edit" ? editingTask : null}
                  initialDateKey={
                    taskModalState.mode === "create"
                      ? taskModalState.initialDateKey
                      : todayKey
                  }
                  initialCategory={defaultCreateCategory}
                  categories={state.taskCategories}
                  isCollaborativeSpace={isCollaborativeSpace}
                  participants={weekParticipants}
                  readOnly={isReadOnly}
                  onClose={() => setTaskModalState(null)}
                  onSave={(payload) => {
                    if (taskModalState.mode === "edit" && editingTask) {
                      updateTask(editingTask.id, payload);
                    } else {
                      addTask(payload);
                    }
                  }}
                />
              )
            )}
          </GlassModal>
        );
      })()}

      {/* Editable Categories / Tags Modal */}
      <GlassModal
        open={tagsModalOpen}
        onClose={() => setTagsModalOpen(false)}
        title="Gerenciar etiquetas"
        description="Crie, renomeie, troque cores ou exclua categorias da sua Agenda."
        maxWidthClass="max-w-lg"
        bodyClassName="pb-8"
      >
        {tagsModalOpen && <TagsManagerContent />}
      </GlassModal>
    </div>
  );
}
