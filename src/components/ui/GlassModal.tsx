"use client";

import React, { useEffect, useId, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { acquireBodyScrollLock } from "@/lib/body-scroll-lock";

interface GlassModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  titleBadge?: React.ReactNode;
  description?: string;
  maxWidthClass?: string;
  dismissible?: boolean;
  footer?: React.ReactNode;
  bodyClassName?: string;
  children: React.ReactNode;
}

const emptySubscribe = () => () => {};

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

export function GlassModal({
  open,
  onClose,
  title,
  titleBadge,
  description,
  maxWidthClass = "max-w-xl",
  dismissible = true,
  footer,
  bodyClassName = "",
  children,
}: GlassModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);
  const wasOpenRef = useRef(false);
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    onCloseRef.current = onClose;
    dismissibleRef.current = dismissible;
  }, [onClose, dismissible]);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }

    const justOpened = !wasOpenRef.current;
    wasOpenRef.current = true;

    const container = dialogRef.current;
    const activeBeforeFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousActiveElement =
      activeBeforeFocus && !container?.contains(activeBeforeFocus)
        ? activeBeforeFocus
        : null;

    const releaseScrollLock = acquireBodyScrollLock();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (dismissibleRef.current) {
          onCloseRef.current();
        }
        return;
      }

      if (e.key === "Tab") {
        const currentContainer = dialogRef.current;
        if (!currentContainer) return;

        const focusables = Array.from(
          currentContainer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.getClientRects().length > 0);

        if (focusables.length === 0) {
          e.preventDefault();
          currentContainer.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (
            !active ||
            active === first ||
            active === currentContainer ||
            !currentContainer.contains(active)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          !active ||
          active === last ||
          !currentContainer.contains(active)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);

    if (
      justOpened &&
      container &&
      !container.contains(document.activeElement)
    ) {
      container.focus();
    }

    return () => {
      wasOpenRef.current = false;
      releaseScrollLock();
      document.removeEventListener("keydown", handleKeyDown, true);
      if (previousActiveElement && previousActiveElement.isConnected) {
        previousActiveElement.focus();
      }
    };
  }, [open]);

  if (!isClient) {
    return null;
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={dismissible ? onClose : undefined}
            className="fixed inset-0 bg-slate-950/55 dark:bg-black/75 backdrop-blur-md"
          />

          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className={`relative z-10 w-full ${maxWidthClass} max-h-[90dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white/95 dark:bg-[#0B0D14]/92 backdrop-blur-xl border border-black/[0.08] dark:border-white/[0.10] shadow-2xl outline-none`}
          >
            <div className="shrink-0 flex items-start justify-between gap-4 px-5 sm:px-6 pt-5 pb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id={titleId}
                    className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)] truncate"
                  >
                    {title}
                  </h2>
                  {titleBadge}
                </div>
                {description && (
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {description}
                  </p>
                )}
              </div>
              {dismissible && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar janela"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div
              className={`flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 pb-6 ${bodyClassName}`}
            >
              {children}
            </div>

            {footer && (
              <div className="shrink-0 border-t border-black/[0.06] dark:border-white/[0.06] bg-white/95 dark:bg-[#0B0D14]/92 backdrop-blur-xl px-5 sm:px-6 py-3.5">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
