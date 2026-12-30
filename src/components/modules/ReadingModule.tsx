"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  BookCheck,
  BookOpen,
  Calculator,
  Minus,
  PenLine,
  Plus,
  Quote,
  Star,
  Trash2,
} from "lucide-react";
import { useCreativeLife } from "@/context/CreativeLifeContext";
import {
  addDaysToDate,
  formatShortPtBrDate,
  parseDateKey,
  toDateKey,
} from "@/lib/date-utils";
import type { BookItem, BookStatus } from "@/lib/storage";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassModal } from "@/components/ui/GlassModal";
import { GlassSelect } from "@/components/ui/GlassSelect";

function BookFormContent({
  formId,
  editingBook,
  todayKey,
  onClose,
  onSave,
}: {
  formId: string;
  editingBook: BookItem | null;
  todayKey: string;
  onClose: () => void;
  onSave: (payload: Omit<BookItem, "id">, editingId?: string) => void;
}) {
  const [title, setTitle] = useState(editingBook?.title ?? "");
  const [author, setAuthor] = useState(editingBook?.author ?? "");
  const [totalPages, setTotalPages] = useState(
    String(editingBook?.totalPages ?? 250)
  );
  const [currentPage, setCurrentPage] = useState(
    String(editingBook?.currentPage ?? 0)
  );
  const [status, setStatus] = useState<BookStatus>(
    editingBook?.status ?? "reading"
  );
  const [rating, setRating] = useState<number>(editingBook?.rating ?? 5);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const total = Math.max(1, Number(totalPages) || 1);
    const current =
      status === "finished"
        ? total
        : Math.max(0, Math.min(total, Number(currentPage) || 0));

    onSave(
      {
        title: cleanTitle,
        author: author.trim() || "Autor",
        totalPages: total,
        currentPage: current,
        status,
        rating: status === "finished" ? rating : undefined,
        startedAt: editingBook?.startedAt ?? todayKey,
        finishedAt:
          status === "finished"
            ? editingBook?.finishedAt ?? todayKey
            : undefined,
      },
      editingBook?.id
    );
    onClose();
  };

  return (
    <form id={formId} onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="book-title"
          className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Título do livro
        </label>
        <input
          id="book-title"
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex.: Hábitos Atômicos"
          className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm"
        />
      </div>

      <div>
        <label
          htmlFor="book-author"
          className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Autor
        </label>
        <input
          id="book-author"
          type="text"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder="Ex.: James Clear"
          className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="book-total-pages"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Total de páginas
          </label>
          <input
            id="book-total-pages"
            type="number"
            min={1}
            value={totalPages}
            onChange={(e) => setTotalPages(e.target.value)}
            className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm tabular-nums"
          />
        </div>
        <div>
          <label
            htmlFor="book-current-page"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Página atual
          </label>
          <input
            id="book-current-page"
            type="number"
            min={0}
            value={currentPage}
            onChange={(e) => setCurrentPage(e.target.value)}
            disabled={status === "finished"}
            className="cl-input w-full rounded-xl px-3.5 py-2.5 text-sm tabular-nums disabled:opacity-50"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
          Estante
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: "reading", label: "Lendo agora" },
              { id: "finished", label: "Já li" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatus(opt.id)}
              className={`rounded-xl border py-2.5 text-xs font-semibold cursor-pointer ${
                status === opt.id
                  ? "border-[#B8FF00] bg-[#B8FF00] text-[#09090B]"
                  : "border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-primary)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {status === "finished" && (
        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Avaliação
          </label>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                aria-label={`Nota ${star} de 5`}
                className="p-1.5 cursor-pointer"
              >
                <Star
                  className={`h-5 w-5 ${
                    star <= rating
                      ? "fill-[#B8FF00] text-[#65A30D] dark:text-[#B8FF00]"
                      : "text-[var(--text-secondary)] opacity-45"
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}

export function ReadingModule() {
  const {
    state,
    todayKey,
    currentDate,
    isReadOnly,
    updateProfile,
    addBook,
    updateBook,
    deleteBook,
    addQuote,
    deleteQuote,
  } = useCreativeLife();

  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [paceModalOpen, setPaceModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<BookItem | null>(null);
  const [pageDrafts, setPageDrafts] = useState<Record<string, string>>({});

  const readingBooks = useMemo(
    () => state.books.filter((b) => b.status === "reading"),
    [state.books]
  );
  const finishedBooks = useMemo(
    () => state.books.filter((b) => b.status === "finished"),
    [state.books]
  );

  // Pace Calculator state
  const [calcBookId, setCalcBookId] = useState<string>(
    () => readingBooks[0]?.id ?? "custom"
  );
  const [customTotal, setCustomTotal] = useState("300");
  const [customCurrent, setCustomCurrent] = useState("60");
  const [pagesPerDay, setPagesPerDay] = useState("20");
  const [targetFinishDate, setTargetFinishDate] = useState(() =>
    currentDate ? toDateKey(addDaysToDate(currentDate, 14)) : "2027-01-15"
  );

  // Quotes state
  const [quoteText, setQuoteText] = useState("");
  const [quoteBookTitle, setQuoteBookTitle] = useState("");
  const [quotePage, setQuotePage] = useState("");

  const selectedCalcBook =
    readingBooks.find((b) => b.id === calcBookId) ??
    (calcBookId === "custom" ? null : readingBooks[0] ?? null);

  const calcBookOptions = useMemo(
    () => [
      ...readingBooks.map((b) => ({
        value: b.id,
        label: `${b.title} (${b.currentPage}/${b.totalPages}p)`,
      })),
      { value: "custom", label: "Páginas personalizadas" },
    ],
    [readingBooks]
  );

  const calcTotalPages = selectedCalcBook
    ? selectedCalcBook.totalPages
    : Math.max(1, Number(customTotal) || 1);
  const calcCurrentPage = selectedCalcBook
    ? selectedCalcBook.currentPage
    : Math.max(0, Math.min(calcTotalPages, Number(customCurrent) || 0));
  const remainingPages = Math.max(0, calcTotalPages - calcCurrentPage);
  const safePace = Math.max(1, Number(pagesPerDay) || 1);
  const daysAtCurrentPace =
    remainingPages === 0 ? 0 : Math.ceil(remainingPages / safePace);
  const predictedFinishKey = currentDate
    ? toDateKey(addDaysToDate(currentDate, daysAtCurrentPace))
    : todayKey;

  const daysUntilTarget = useMemo(() => {
    if (!targetFinishDate) return 1;
    const target = parseDateKey(targetFinishDate);
    const base = parseDateKey(todayKey);
    const diffMs = target.getTime() - base.getTime();
    return Math.max(1, Math.round(diffMs / 86_400_000));
  }, [targetFinishDate, todayKey]);

  const neededPagesPerDay =
    remainingPages === 0 ? 0 : Math.ceil(remainingPages / daysUntilTarget);

  const yearlyGoal = Math.max(1, state.profile.yearlyBooksGoal);
  const booksProgressPct = Math.min(
    100,
    Math.round((finishedBooks.length / yearlyGoal) * 100)
  );

  const handleSaveBook = (
    payload: Omit<BookItem, "id">,
    editingId?: string
  ) => {
    if (editingId) {
      updateBook(editingId, payload);
    } else {
      addBook(payload);
    }
  };

  const handleAddQuote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = quoteText.trim();
    if (!cleanText) return;
    addQuote({
      text: cleanText,
      bookTitle: quoteBookTitle.trim() || readingBooks[0]?.title || "Leitura",
      page: quotePage ? Number(quotePage) || undefined : undefined,
    });
    setQuoteText("");
    setQuoteBookTitle("");
    setQuotePage("");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[var(--accent-purple-text)]">
            Biblioteca pessoal
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Leituras
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Acompanhe livros, calcule seu ritmo diário e guarde citações
            marcantes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setPaceModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass)] backdrop-blur-xl px-4 py-2.5 font-display text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-purple-border)] transition-colors cursor-pointer"
          >
            <Calculator className="h-3.5 w-3.5 text-[var(--accent-purple-text)]" />
            <span>Calculadora de Ritmo</span>
          </button>

          {!isReadOnly && (
            <button
              type="button"
              onClick={() => {
                setEditingBook(null);
                setBookModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-full bg-[#B8FF00] px-5 py-2.5 font-display text-xs font-bold text-[#09090B] transition-transform hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Novo livro</span>
            </button>
          )}
        </div>
      </section>

      {/* Annual Books Goal Banner */}
      <GlassCard padding="md">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-purple-soft)] border border-[var(--accent-purple-border)] px-3 py-1 text-xs font-semibold text-[var(--accent-purple-text)]">
            <BookOpen className="h-3.5 w-3.5" />
            Meta anual de leitura
          </span>
          {!isReadOnly && (
            <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-1.5 py-0.5">
              <button
                type="button"
                onClick={() =>
                  updateProfile({
                    yearlyBooksGoal: Math.max(1, yearlyGoal - 1),
                  })
                }
                aria-label="Diminuir meta anual de livros"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="text-xs font-semibold text-[var(--text-primary)] tabular-nums px-1">
                Meta: {yearlyGoal}
              </span>
              <button
                type="button"
                onClick={() =>
                  updateProfile({ yearlyBooksGoal: yearlyGoal + 1 })
                }
                aria-label="Aumentar meta anual de livros"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="mt-3 flex items-baseline justify-between gap-2">
          <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {finishedBooks.length}{" "}
            <span className="text-base font-medium text-[var(--text-secondary)]">
              / {yearlyGoal} livros concluídos
            </span>
          </p>
          <span className="font-display text-sm font-bold text-[var(--accent-lime-text)] tabular-nums">
            {booksProgressPct}%
          </span>
        </div>

        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[var(--accent-lime-fill)]"
            initial={false}
            animate={{ width: `${booksProgressPct}%` }}
            transition={{ type: "spring", stiffness: 220, damping: 26 }}
          />
        </div>
      </GlassCard>

      {/* Lendo Agora (Full-Width 1-to-2 Column Grid) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Lendo agora ({readingBooks.length})
          </h2>
        </div>

        {readingBooks.length === 0 ? (
          <GlassCard padding="md" className="text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Nenhum livro em andamento.
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Adicione sua leitura atual para acompanhar páginas e ritmo.
            </p>
          </GlassCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {readingBooks.map((book) => {
              const pct = Math.min(
                100,
                Math.round(
                  (book.currentPage / Math.max(1, book.totalPages)) * 100
                )
              );
              return (
                <GlassCard key={book.id} padding="md">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)] truncate">
                        {book.title}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {book.author}
                      </p>
                    </div>
                    {!isReadOnly && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBook(book);
                            setBookModalOpen(true);
                          }}
                          aria-label={`Editar ${book.title}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <PenLine className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteBook(book.id)}
                          aria-label={`Excluir ${book.title}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex items-baseline justify-between text-xs tabular-nums">
                    <span className="text-[var(--text-primary)] font-medium">
                      Página {book.currentPage} de {book.totalPages}
                    </span>
                    <span className="font-display font-bold text-[var(--accent-lime-text)]">
                      {pct}%
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
                    <motion.div
                      className="h-full rounded-full bg-[var(--accent-lime-fill)]"
                      initial={false}
                      animate={{ width: `${pct}%` }}
                      transition={{
                        type: "spring",
                        stiffness: 220,
                        damping: 24,
                      }}
                    />
                  </div>

                  {!isReadOnly && (
                    <div className="mt-3.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateBook(book.id, {
                            currentPage: book.currentPage + 10,
                          })
                        }
                        className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1.5 font-display text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lime-border)] tabular-nums cursor-pointer"
                      >
                        +10p
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateBook(book.id, {
                            currentPage: book.currentPage + 25,
                          })
                        }
                        className="rounded-full bg-[#B8FF00] px-3 py-1.5 font-display text-xs font-bold text-[#09090B] tabular-nums cursor-pointer"
                      >
                        +25p
                      </button>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const raw = (pageDrafts[book.id] ?? "").trim();
                          if (!raw) return;
                          const val = Number(raw);
                          if (!Number.isNaN(val)) {
                            updateBook(book.id, { currentPage: val });
                            setPageDrafts((prev) => ({
                              ...prev,
                              [book.id]: "",
                            }));
                          }
                        }}
                        className="flex items-center gap-1"
                      >
                        <input
                          type="number"
                          min={0}
                          max={book.totalPages}
                          value={pageDrafts[book.id] ?? ""}
                          onChange={(e) =>
                            setPageDrafts((prev) => ({
                              ...prev,
                              [book.id]: e.target.value,
                            }))
                          }
                          placeholder="Ir pág."
                          aria-label={`Atualizar página exata de ${book.title}`}
                          className="cl-input w-20 rounded-full px-2.5 py-1 text-xs tabular-nums"
                        />
                        <button
                          type="submit"
                          aria-label={`Confirmar página de ${book.title}`}
                          className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-hover)] px-2.5 py-1 font-display text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--accent-lime-border)] cursor-pointer"
                        >
                          OK
                        </button>
                      </form>

                      <button
                        type="button"
                        onClick={() =>
                          updateBook(book.id, {
                            status: "finished",
                            currentPage: book.totalPages,
                            rating: 5,
                          })
                        }
                        className="ml-auto inline-flex items-center gap-1 rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent-lime-border)] hover:text-[var(--accent-lime-text)] cursor-pointer"
                      >
                        <BookCheck className="h-3.5 w-3.5" />
                        <span>Concluir</span>
                      </button>
                    </div>
                  )}
                </GlassCard>
              );
            })}
          </div>
        )}
      </section>

      {/* Finished Books Shelf */}
      <GlassCard padding="md">
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)] mb-3">
          Já li ({finishedBooks.length})
        </h2>
        {finishedBooks.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            Seus livros concluídos aparecerão aqui com avaliação e data de
            término.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {finishedBooks.map((book) => (
              <div
                key={book.id}
                className="rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3.5 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-[var(--text-primary)] line-clamp-1">
                      {book.title}
                    </h3>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => deleteBook(book.id)}
                        aria-label={`Remover livro ${book.title}`}
                        className="text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {book.author}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-glass)]">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => updateBook(book.id, { rating: star })}
                        aria-label={`Avaliar ${book.title} com ${star} estrelas`}
                        className={`p-1.5 ${isReadOnly ? "cursor-default" : "cursor-pointer"}`}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            star <= (book.rating ?? 0)
                              ? "fill-[#B8FF00] text-[#65A30D] dark:text-[#B8FF00]"
                              : "text-[var(--text-secondary)] opacity-45"
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {book.finishedAt
                      ? formatShortPtBrDate(book.finishedAt)
                      : `${book.totalPages}p`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Citações Favoritas */}
      <GlassCard padding="md">
        <div className="flex items-center gap-2 mb-4">
          <Quote className="h-4 w-4 text-[var(--accent-purple-text)]" />
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Citações favoritas
          </h2>
        </div>

        {!isReadOnly && (
          <form
            onSubmit={handleAddQuote}
            className="mb-4 rounded-2xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-3.5 space-y-2.5"
          >
            <textarea
              rows={2}
              value={quoteText}
              onChange={(e) => setQuoteText(e.target.value)}
              placeholder="Salve um trecho marcante da sua leitura..."
              aria-label="Texto da citação"
              className="cl-input w-full rounded-xl px-3 py-2 text-xs resize-none"
            />
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={quoteBookTitle}
                onChange={(e) => setQuoteBookTitle(e.target.value)}
                placeholder="Livro (ex.: Essencialismo)"
                className="cl-input flex-1 rounded-xl px-3 py-2 text-xs"
              />
              <input
                type="number"
                min={1}
                value={quotePage}
                onChange={(e) => setQuotePage(e.target.value)}
                placeholder="Pág."
                className="cl-input w-24 rounded-xl px-3 py-2 text-xs tabular-nums"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#B8FF00] px-4 py-2 font-display text-xs font-bold text-[#09090B] cursor-pointer"
              >
                Salvar citação
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {state.quotes.map((q) => (
            <div
              key={q.id}
              className="rounded-xl border border-[var(--border-glass)] bg-[var(--surface-subtle)] p-4 flex flex-col justify-between gap-3"
            >
              <p className="text-sm italic leading-relaxed text-[var(--text-primary)]">
                &ldquo;{q.text}&rdquo;
              </p>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-glass)] text-xs text-[var(--text-secondary)]">
                <span className="truncate">
                  {q.bookTitle}
                  {q.page ? `, p. ${q.page}` : ""}
                </span>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => deleteQuote(q.id)}
                    aria-label="Excluir citação"
                    className="text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* Pace Calculator Modal */}
      <GlassModal
        open={paceModalOpen}
        onClose={() => setPaceModalOpen(false)}
        title="Calculadora de Ritmo"
        description="Calcule sua previsão de término ou o ritmo diário necessário"
        maxWidthClass="max-w-md"
        bodyClassName="pb-8"
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="calc-book-select"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Livro de referência
            </label>
            <GlassSelect
              id="calc-book-select"
              value={selectedCalcBook ? selectedCalcBook.id : "custom"}
              onChange={setCalcBookId}
              ariaLabel="Livro de referência"
              size="sm"
              options={calcBookOptions}
            />
          </div>

          {!selectedCalcBook && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="calc-current"
                  className="block text-[11px] text-[var(--text-secondary)] mb-1"
                >
                  Página atual
                </label>
                <input
                  id="calc-current"
                  type="number"
                  min={0}
                  value={customCurrent}
                  onChange={(e) => setCustomCurrent(e.target.value)}
                  className="cl-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="calc-total"
                  className="block text-[11px] text-[var(--text-secondary)] mb-1"
                >
                  Total de páginas
                </label>
                <input
                  id="calc-total"
                  type="number"
                  min={1}
                  value={customTotal}
                  onChange={(e) => setCustomTotal(e.target.value)}
                  className="cl-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
                />
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="calc-pace"
                className="text-xs font-medium text-[var(--text-primary)]"
              >
                Ritmo atual (páginas/dia)
              </label>
              <input
                id="calc-pace"
                type="number"
                min={1}
                max={500}
                value={pagesPerDay}
                onChange={(e) => setPagesPerDay(e.target.value)}
                className="cl-input w-20 rounded-lg px-2.5 py-1 text-xs font-bold text-right tabular-nums"
              />
            </div>
            <div className="pt-2 border-t border-[var(--border-glass)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">
                Previsão de término
              </span>
              <span className="font-display font-bold text-[var(--accent-lime-text)] tabular-nums">
                {formatShortPtBrDate(predictedFinishKey)} ({daysAtCurrentPace}d)
              </span>
            </div>
          </div>

          <div className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="calc-target-date"
                className="text-xs font-medium text-[var(--text-primary)]"
              >
                Data-meta desejada
              </label>
              <input
                id="calc-target-date"
                type="date"
                value={targetFinishDate}
                onChange={(e) => setTargetFinishDate(e.target.value)}
                className="cl-input rounded-lg px-2.5 py-1 text-xs tabular-nums"
              />
            </div>
            <div className="pt-2 border-t border-[var(--border-glass)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">
                Ritmo necessário ({remainingPages}p restantes)
              </span>
              <span className="font-display font-bold text-[var(--accent-lime-text)] tabular-nums">
                {neededPagesPerDay} pág/dia
              </span>
            </div>
          </div>
        </div>
      </GlassModal>

      {/* Book Create/Edit Modal */}
      <GlassModal
        open={bookModalOpen}
        onClose={() => setBookModalOpen(false)}
        title={editingBook ? "Editar livro" : "Adicionar livro"}
        description="Registre sua leitura atual ou um livro já concluído na sua estante."
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setBookModalOpen(false)}
              className="rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.08] dark:border-white/[0.10] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="book-editor-form"
              className="rounded-full bg-[#B8FF00] hover:bg-[#b5f226] px-5 py-2 font-display text-xs font-bold text-[#09090B] shadow-none transition-colors cursor-pointer"
            >
              {editingBook ? "Salvar livro" : "Adicionar livro"}
            </button>
          </div>
        }
      >
        {bookModalOpen && (
          <BookFormContent
            key={editingBook?.id ?? "new-book"}
            formId="book-editor-form"
            editingBook={editingBook}
            todayKey={todayKey}
            onClose={() => setBookModalOpen(false)}
            onSave={handleSaveBook}
          />
        )}
      </GlassModal>
    </div>
  );
}
