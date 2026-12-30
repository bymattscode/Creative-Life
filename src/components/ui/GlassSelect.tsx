"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";

export interface GlassSelectOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
  swatchClass?: string;
}

interface GlassSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: GlassSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  className?: string;
  size?: "sm" | "md";
  variant?: "default" | "pill";
  leadingIcon?: React.ReactNode;
  disabled?: boolean;
}

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
  openUpward: boolean;
}

export function GlassSelect({
  value,
  onChange,
  options,
  placeholder = "Selecionar...",
  ariaLabel,
  id,
  className = "",
  size = "md",
  variant = "default",
  leadingIcon,
  disabled = false,
}: GlassSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 220 && rect.top > 220;
    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left: rect.left,
      width: rect.width,
      openUpward,
    });
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        listboxRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) =>
          options.length === 0 ? -1 : (prev + 1) % options.length
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          options.length === 0
            ? -1
            : prev <= 0
              ? options.length - 1
              : prev - 1
        );
      } else if (e.key === "Enter" && activeIndex >= 0 && options[activeIndex]) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onChange(options[activeIndex].value);
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleScroll = (e: Event) => {
      if (listboxRef.current && listboxRef.current.contains(e.target as Node)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", handleScroll, true);

    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [open, activeIndex, options, onChange, updatePosition]);

  const toggleOpen = () => {
    if (disabled) return;
    if (open) {
      setOpen(false);
      return;
    }
    updatePosition();
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  };

  const triggerVariantClass =
    variant === "pill"
      ? "rounded-full border border-[var(--border-glass)] bg-[var(--surface-glass)] hover:border-[var(--border-strong)] px-3.5 py-2 font-display text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus-visible:border-[var(--border-strong)] focus-visible:ring-1 focus-visible:ring-[var(--focus-ring)]"
      : size === "sm"
        ? "border border-[var(--border-glass)] bg-[var(--surface-input)] hover:border-[var(--border-strong)] text-[var(--text-primary)] px-3 py-1.5 text-xs rounded-xl min-h-[34px] focus:outline-none focus-visible:border-[var(--border-strong)] focus-visible:ring-1 focus-visible:ring-[var(--focus-ring)]"
        : "border border-[var(--border-glass)] bg-[var(--surface-input)] hover:border-[var(--border-strong)] text-[var(--text-primary)] px-3.5 py-2.5 text-sm rounded-xl min-h-[42px] focus:outline-none focus-visible:border-[var(--border-strong)] focus-visible:ring-1 focus-visible:ring-[var(--focus-ring)]";

  const popover =
    typeof document !== "undefined"
      ? createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                ref={listboxRef}
                id={listboxId}
                role="listbox"
                initial={{
                  opacity: 0,
                  y: coords.openUpward ? 4 : -4,
                  scale: 0.98,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: coords.openUpward ? 4 : -4,
                  scale: 0.98,
                }}
                transition={{ duration: 0.14 }}
                style={{
                  position: "fixed",
                  top: coords.openUpward ? undefined : coords.top,
                  bottom: coords.openUpward
                    ? window.innerHeight - coords.top
                    : undefined,
                  left: Math.min(
                    coords.left,
                    Math.max(
                      8,
                      window.innerWidth -
                        Math.max(
                          coords.width,
                          variant === "pill" ? 168 : coords.width
                        ) -
                        8
                    )
                  ),
                  width: Math.max(
                    coords.width,
                    variant === "pill" ? 168 : coords.width
                  ),
                }}
                className="z-[70] max-h-60 overflow-y-auto rounded-2xl border border-black/[0.08] dark:border-white/[0.10] bg-white/95 dark:bg-[#0B0D14]/92 backdrop-blur-xl p-1.5 shadow-2xl"
              >
                {options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === activeIndex;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs sm:text-sm transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[var(--accent-lime-soft)] text-[var(--text-primary)] font-semibold"
                          : isHighlighted
                            ? "bg-[var(--surface-hover)] text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0 truncate">
                        {opt.swatchClass && (
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${opt.swatchClass}`}
                          />
                        )}
                        {opt.icon && (
                          <span className="shrink-0 flex items-center">
                            {opt.icon}
                          </span>
                        )}
                        <span className="truncate">{opt.label}</span>
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-lime-text)]" />
                      )}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={toggleOpen}
        className={`w-full flex items-center justify-between gap-2 text-left transition-all ${triggerVariantClass} ${
          disabled ? "opacity-55 cursor-not-allowed" : "cursor-pointer"
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {leadingIcon && (
            <span className="shrink-0 flex items-center">{leadingIcon}</span>
          )}
          {selectedOption?.swatchClass && (
            <span
              className={`h-2 w-2 rounded-full shrink-0 ${selectedOption.swatchClass}`}
            />
          )}
          {selectedOption?.icon && (
            <span className="shrink-0 flex items-center">
              {selectedOption.icon}
            </span>
          )}
          <span
            className={`truncate ${
              selectedOption
                ? "text-[var(--text-primary)] font-medium"
                : "text-[var(--text-secondary)]"
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {popover}
    </div>
  );
}
