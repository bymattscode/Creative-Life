"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bold,
  Check,
  CheckSquare,
  Heading2,
  Italic,
  List,
  Pin,
  Plus,
  Quote,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import { formatShortPtBrDate } from "@/lib/date-utils";
import {
  htmlToPlainText,
  markdownToInitialHtml,
  sanitizeNoteHtml,
} from "@/lib/note-format";
import type { NoteItem } from "@/lib/storage";
import { GlassCard } from "@/components/ui/GlassCard";

function formatUpdatedDate(iso: string): string {
  const datePart = iso.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return formatShortPtBrDate(datePart);
  }
  return "";
}

function getPreviewExcerpt(note: NoteItem): string {
  if (note.contentHtml) {
    const plain = htmlToPlainText(note.contentHtml);
    if (plain) return plain;
  }
  const cleanLegacy = note.content
    .replace(/[#>*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleanLegacy || "Nota em branco...";
}

interface NoteSheetEditorProps {
  note: NoteItem;
  isReadOnly: boolean;
  hasCollaborators: boolean;
  onBackMobile: () => void;
  onUpdate: (patch: Partial<Omit<NoteItem, "id" | "createdAt">>) => void;
  onTogglePin: () => void;
  onDelete: () => void;
}

function NoteSheetEditor({
  note,
  isReadOnly,
  hasCollaborators,
  onBackMobile,
  onUpdate,
  onTogglePin,
  onDelete,
}: NoteSheetEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const checklistInputRef = useRef<HTMLInputElement>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);
  const initialHtmlRef = useRef<string>(
    note.contentHtml !== undefined
      ? sanitizeNoteHtml(note.contentHtml)
      : markdownToInitialHtml(note.content)
  );

  const [addingTag, setAddingTag] = useState(false);
  const [tagDraft, setTagDraft] = useState("");
  const [checklistVisible, setChecklistVisible] = useState(
    () => note.checklist.length > 0
  );
  const [checklistDraft, setChecklistDraft] = useState("");

  // Populate clean sanitized HTML once when this note instance mounts (component is keyed by note.id)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.innerHTML = initialHtmlRef.current;
  }, []);

  // Sync incoming Realtime note updates into the open editor when not actively typing
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const isActivelyFocused =
      typeof document !== "undefined" && document.activeElement === el;
    if (!isReadOnly && isActivelyFocused) return;
    const nextHtml =
      note.contentHtml !== undefined
        ? sanitizeNoteHtml(note.contentHtml)
        : markdownToInitialHtml(note.content);
    if (el.innerHTML !== nextHtml) {
      el.innerHTML = nextHtml;
    }
  }, [note.contentHtml, note.content, isReadOnly]);

  const syncFromEditor = (cleanDom = false) => {
    if (isReadOnly) return;
    const el = editorRef.current;
    if (!el) return;
    let safeHtml = sanitizeNoteHtml(el.innerHTML);
    const plain = htmlToPlainText(safeHtml);
    if (plain === "") {
      safeHtml = "";
      if (el.innerHTML !== "") {
        el.innerHTML = "";
      }
    } else if (cleanDom && el.innerHTML !== safeHtml) {
      el.innerHTML = safeHtml;
    }
    onUpdate({
      contentHtml: safeHtml,
      content: plain,
    });
  };

  const applyCommand = (command: string, value?: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();

    if (command === "toggleBlock" && value) {
      const currentBlock = (
        document.queryCommandValue("formatBlock") || ""
      ).toLowerCase();
      if (value === "blockquote" && currentBlock.includes("blockquote")) {
        document.execCommand("outdent");
      } else {
        const targetTag = currentBlock.includes(value) ? "p" : value;
        document.execCommand("formatBlock", false, `<${targetTag}>`);
      }
    } else {
      document.execCommand(command, false, value);
    }

    syncFromEditor(false);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const plain = e.clipboardData.getData("text/plain");
    document.execCommand("insertText", false, plain);
    syncFromEditor(false);
  };

  const handleOpenChecklist = () => {
    setChecklistVisible(true);
    window.requestAnimationFrame(() => {
      checklistInputRef.current?.focus();
    });
  };

  const handleCommitTag = () => {
    const clean = tagDraft.trim();
    if (clean && !note.tags.includes(clean)) {
      onUpdate({ tags: [...note.tags, clean] });
    }
    setTagDraft("");
    setAddingTag(false);
  };

  const handleAddChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = checklistDraft.trim();
    if (!clean) return;
    onUpdate({
      checklist: [
        ...note.checklist,
        { id: `nc-${Date.now().toString(36)}`, text: clean, checked: false },
      ],
    });
    setChecklistDraft("");
    checklistInputRef.current?.focus();
  };

  const updatedLabel = formatUpdatedDate(note.updatedAt);

  return (
    <div className="h-full min-h-[500px] flex flex-col">
      {/* Mobile Back Link */}
      <div className="lg:hidden mb-3">
        <button
          type="button"
          onClick={onBackMobile}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Voltar para lista</span>
        </button>
      </div>

      {/* Row 1: Large Borderless Title + Inline Pin / Salvo / Delete Actions */}
      <div className="flex items-start justify-between gap-3">
        <input
          type="text"
          readOnly={isReadOnly}
          value={note.title}
          onChange={(e) => {
            if (!isReadOnly) onUpdate({ title: e.target.value });
          }}
          placeholder="Sem título..."
          aria-label="Título da nota"
          className="flex-1 min-w-0 bg-transparent border-0 p-0 font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:outline-none focus:ring-0 focus-visible:outline-none"
        />

        {!isReadOnly && (
          <div className="flex items-center gap-1.5 shrink-0 pt-1">
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] select-none">
              <Check className="h-3 w-3 text-[var(--accent-lime-text)]" />
              <span>Salvo</span>
            </span>

            <button
              type="button"
              onClick={onTogglePin}
              aria-label={note.pinned ? "Desafixar nota" : "Fixar nota"}
              aria-pressed={Boolean(note.pinned)}
              title={note.pinned ? "Desafixar do topo" : "Fixar no topo"}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                note.pinned
                  ? "bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Pin className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onDelete}
              aria-label="Excluir nota atual"
              title="Excluir nota"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Row 2: Subtle Inline Tags + Last Edited */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {note.tags.map((tag) => (
            <span
              key={tag}
              className="group/tag inline-flex items-center gap-1 rounded-full bg-black/[0.045] dark:bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
            >
              <span>#{tag}</span>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({ tags: note.tags.filter((t) => t !== tag) })
                  }
                  aria-label={`Remover tag ${tag}`}
                  className="opacity-50 group-hover/tag:opacity-100 focus-visible:opacity-100 hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              )}
            </span>
          ))}

          {!isReadOnly &&
            (addingTag ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCommitTag();
                }}
                className="inline-flex items-center"
              >
                <input
                  ref={tagInputRef}
                  type="text"
                  autoFocus
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onBlur={handleCommitTag}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setTagDraft("");
                      setAddingTag(false);
                    }
                  }}
                  placeholder="Nome da tag..."
                  aria-label="Nova tag"
                  className="w-28 bg-transparent border-b border-[var(--border-strong)] px-1 py-0.5 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus-visible:outline-none"
                />
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingTag(true)}
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Tag</span>
              </button>
            ))}
        </div>

        {(updatedLabel || (hasCollaborators && note.updatedByName)) && (
          <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
            {hasCollaborators && note.updatedByName
              ? `Editado por ${note.updatedByName}${updatedLabel ? ` · ${updatedLabel}` : ""}`
              : `Editada em ${updatedLabel}`}
          </span>
        )}
      </div>

      {/* Row 3: Minimalist Hairline Formatting Toolbar (hidden in Read-Only) */}
      {!isReadOnly ? (
        <div
          role="toolbar"
          aria-label="Formatação da nota"
          className="mt-4 py-1.5 border-y border-black/[0.06] dark:border-white/[0.06] flex flex-wrap items-center gap-0.5"
        >
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand("bold")}
          title="Negrito (Ctrl+B)"
          aria-label="Negrito"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Bold className="h-4 w-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand("italic")}
          title="Itálico (Ctrl+I)"
          aria-label="Itálico"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Italic className="h-4 w-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand("toggleBlock", "h2")}
          title="Título de seção"
          aria-label="Título"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Heading2 className="h-4 w-4" />
        </button>

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-px bg-black/[0.08] dark:bg-white/[0.08]"
        />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand("insertUnorderedList")}
          title="Lista com marcadores"
          aria-label="Lista"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <List className="h-4 w-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleOpenChecklist}
          title="Checklist interativo"
          aria-label="Checklist interativo"
          className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
            checklistVisible || note.checklist.length > 0
              ? "text-[var(--accent-lime-text)] bg-[var(--accent-lime-soft)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          }`}
        >
          <CheckSquare className="h-4 w-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyCommand("toggleBlock", "blockquote")}
          title="Citação"
          aria-label="Citação"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Quote className="h-4 w-4" />
        </button>
        </div>
      ) : (
        <div className="mt-4 border-t border-black/[0.06] dark:border-white/[0.06]" />
      )}

      {/* Row 4: Open Borderless WYSIWYG Writing Surface */}
      <div
        ref={editorRef}
        contentEditable={!isReadOnly}
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-readonly={isReadOnly}
        aria-label="Conteúdo da nota"
        data-placeholder={
          isReadOnly ? "Nota em branco." : "Comece a escrever suas ideias..."
        }
        onInput={() => syncFromEditor(false)}
        onBlur={() => syncFromEditor(true)}
        onPaste={isReadOnly ? undefined : handlePaste}
        className="note-sheet flex-1 min-h-[240px] py-5"
      />

      {/* Row 5: Seamless Borderless Inline Checklist Zone (Zero Outer Box) */}
      {((checklistVisible && !isReadOnly) || note.checklist.length > 0) && (
        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06] space-y-1.5">
          {note.checklist.length > 0 && (
            <div className="flex items-center justify-between pb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Checklist
              </span>
              <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                {note.checklist.filter((c) => c.checked).length}/
                {note.checklist.length}
              </span>
            </div>
          )}

          {note.checklist.map((item) => (
            <div
              key={item.id}
              className="group/item flex items-center gap-2.5 py-1"
            >
              <button
                type="button"
                disabled={isReadOnly}
                onClick={() =>
                  onUpdate({
                    checklist: note.checklist.map((c) =>
                      c.id === item.id ? { ...c, checked: !c.checked } : c
                    ),
                  })
                }
                aria-label={`Alternar item ${item.text}`}
                className={`flex h-6 w-6 -ml-1 shrink-0 items-center justify-center rounded-md ${
                  isReadOnly
                    ? "cursor-default opacity-80"
                    : "hover:bg-[var(--surface-hover)] cursor-pointer"
                }`}
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                    item.checked
                      ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                      : "border-[var(--border-strong)]"
                  }`}
                >
                  {item.checked && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
              </button>

              <input
                type="text"
                readOnly={isReadOnly}
                value={item.text}
                onChange={(e) => {
                  if (isReadOnly) return;
                  onUpdate({
                    checklist: note.checklist.map((c) =>
                      c.id === item.id ? { ...c, text: e.target.value } : c
                    ),
                  });
                }}
                aria-label="Editar texto do item do checklist"
                className={`flex-1 min-w-0 bg-transparent border-0 rounded px-1 -mx-1 py-0.5 text-sm outline-none focus-visible:outline-none focus-visible:bg-[var(--surface-hover)] transition-colors ${
                  item.checked
                    ? "line-through text-[var(--text-muted)]"
                    : "text-[var(--text-primary)]"
                }`}
              />

              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({
                      checklist: note.checklist.filter((c) => c.id !== item.id),
                    })
                  }
                  aria-label={`Remover item ${item.text}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] opacity-60 sm:opacity-0 sm:group-hover/item:opacity-100 focus-visible:opacity-100 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 transition-opacity cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}

          {!isReadOnly && (
            <form
              onSubmit={handleAddChecklistItem}
              className="flex items-center gap-2.5 pt-1"
            >
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-dashed border-[var(--border-strong)] text-[var(--text-muted)]">
                <Plus className="h-2.5 w-2.5" />
              </span>
              <input
                ref={checklistInputRef}
                type="text"
                value={checklistDraft}
                onChange={(e) => setChecklistDraft(e.target.value)}
                placeholder="Adicionar item ao checklist (Enter)..."
                aria-label="Novo item do checklist"
                className="flex-1 min-w-0 bg-transparent border-0 py-1 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus-visible:outline-none"
              />
              {checklistDraft.trim() && (
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--surface-hover)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[#B8FF00] hover:text-[#09090B] transition-colors cursor-pointer shrink-0"
                >
                  Adicionar
                </button>
              )}
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export function NotesModule() {
  const {
    state,
    isCollaborativeSpace,
    isReadOnly,
    addNote,
    updateNote,
    togglePinNote,
    deleteNote,
  } = useCreativeLife();

  const [noteSearch, setNoteSearch] = useState("");
  const [selectedTag, setSelectedTag] = useState<string>("all");
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(
    state.notes[0]?.id ?? null
  );
  const [mobileShowEditor, setMobileShowEditor] = useState(false);

  const allNoteTags = useMemo(() => {
    const set = new Set<string>();
    for (const note of state.notes) {
      for (const t of note.tags) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.notes]);

  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    return [...state.notes]
      .filter((note) => {
        const matchesTag =
          selectedTag === "all" || note.tags.includes(selectedTag);
        if (!matchesTag) return false;
        if (!q) return true;
        return (
          note.title.toLowerCase().includes(q) ||
          note.content.toLowerCase().includes(q) ||
          note.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [state.notes, noteSearch, selectedTag]);

  const activeNote: NoteItem | null = useMemo(() => {
    if (selectedNoteId) {
      const found = state.notes.find((n) => n.id === selectedNoteId);
      if (found) return found;
    }
    return filteredNotes[0] ?? state.notes[0] ?? null;
  }, [selectedNoteId, state.notes, filteredNotes]);

  const handleCreateNote = () => {
    const created = addNote({
      title: "",
      content: "",
      contentHtml: "",
      tags: selectedTag !== "all" ? [selectedTag] : [],
      checklist: [],
    });
    setSelectedNoteId(created.id);
    setMobileShowEditor(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[var(--accent-purple-text)]">
            Caderno & base de ideias
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Notas & Ideias
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Escrita limpa estilo Notion com formatação visual, notas fixadas e
            checklists integrados.
          </p>
        </div>

        {!isReadOnly && (
          <button
            type="button"
            onClick={handleCreateNote}
            className="inline-flex items-center self-start sm:self-auto gap-2 rounded-full bg-[#B8FF00] px-5 py-2.5 font-display text-xs font-bold text-[#09090B] transition-transform hover:scale-[1.01] active:scale-[0.99] cursor-pointer shrink-0"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Nova nota</span>
          </button>
        )}
      </section>

      {/* Equal-Height 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-4 items-stretch">
        {/* Left Panel: Refined Note List */}
        <GlassCard
          padding="sm"
          className={`h-full ${mobileShowEditor ? "hidden lg:block" : "block"}`}
        >
          <div className="h-full min-h-[500px] flex flex-col">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={noteSearch}
                onChange={(e) => setNoteSearch(e.target.value)}
                placeholder="Buscar notas..."
                aria-label="Buscar notas"
                className="cl-input w-full rounded-xl pl-8 pr-3 py-2 text-xs"
              />
            </div>

            <div className="mt-3.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedTag("all")}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  selectedTag === "all"
                    ? "bg-[#B8FF00] text-[#09090B]"
                    : "bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Todas
              </button>
              {allNoteTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(tag)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    selectedTag === tag
                      ? "bg-[#B8FF00] text-[#09090B] font-semibold"
                      : "bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>

            <div className="mt-4 flex-1 min-h-0 flex flex-col">
              {filteredNotes.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-center px-3 py-8">
                  <p className="text-xs text-[var(--text-secondary)]">
                    Nenhuma nota encontrada.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[560px] overflow-y-auto pr-0.5">
                  {filteredNotes.map((note) => {
                    const isSelected = activeNote?.id === note.id;
                    const dateStr = formatUpdatedDate(note.updatedAt);

                    return (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => {
                          setSelectedNoteId(note.id);
                          setMobileShowEditor(true);
                        }}
                        className={`relative w-full text-left rounded-xl pl-3.5 pr-3 py-3 transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-black/[0.045] dark:bg-white/[0.065]"
                            : "hover:bg-black/[0.025] dark:hover:bg-white/[0.035]"
                        }`}
                      >
                        {/* Crisp 2.5px left accent edge bar on active note */}
                        {isSelected && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-2.5 bottom-2.5 w-[2.5px] rounded-full bg-[var(--accent-lime-fill)]"
                          />
                        )}

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {note.pinned && (
                              <Pin className="h-3 w-3 shrink-0 text-[var(--accent-purple-text)]" />
                            )}
                            <p className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
                              {note.title || "Sem título"}
                            </p>
                          </div>
                          {dateStr && (
                            <span className="text-[10px] text-[var(--text-muted)] tabular-nums shrink-0">
                              {dateStr}
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-xs text-[var(--text-secondary)] truncate">
                          {getPreviewExcerpt(note)}
                        </p>

                        {note.tags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {note.tags.slice(0, 2).map((t) => (
                              <span
                                key={t}
                                className="rounded-full bg-black/[0.04] dark:bg-white/[0.06] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                              >
                                #{t}
                              </span>
                            ))}
                          </div>
                        )}
                        {isCollaborativeSpace && note.updatedByName && (
                          <p className="mt-1.5 truncate text-[10px] text-[var(--text-secondary)]">
                            Editado por {note.updatedByName}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </GlassCard>

        {/* Right Panel: Clean Open Writing Sheet */}
        <GlassCard
          padding="none"
          className={`h-full p-6 sm:p-8 ${
            mobileShowEditor ? "block" : "hidden lg:block"
          }`}
        >
          {!activeNote ? (
            <div className="h-full min-h-[500px] flex flex-col items-center justify-center text-center px-4">
              <p className="font-display text-base font-semibold text-[var(--text-primary)]">
                Selecione uma nota na lista
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)] max-w-xs">
                Ou clique em Nova nota no topo da página para abrir uma folha em
                branco.
              </p>
            </div>
          ) : (
            <NoteSheetEditor
              key={activeNote.id}
              note={activeNote}
              isReadOnly={isReadOnly}
              hasCollaborators={isCollaborativeSpace}
              onBackMobile={() => setMobileShowEditor(false)}
              onUpdate={(patch) => updateNote(activeNote.id, patch)}
              onTogglePin={() => togglePinNote(activeNote.id)}
              onDelete={() => {
                deleteNote(activeNote.id);
                setSelectedNoteId(null);
                setMobileShowEditor(false);
              }}
            />
          )}
        </GlassCard>
      </div>
    </div>
  );
}
