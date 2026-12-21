"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useScrollLock } from "@/lib/scroll-lock";
import { focusOverlay } from "@/components/ui/overlay-focus";

export function Drawer({
  open,
  title,
  description,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Kept so existing callers still type-check. Panels open in the center. */
  side?: "right" | "left";
  wide?: boolean;
}) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      focusOverlay(dialogRef.current, closeRef.current);
    }, 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      const root = dialogRef.current;
      if (e.key !== "Tab" || !root) return;
      const items = Array.from(
        root.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !root.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !root.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] grid place-items-stretch p-0 sm:place-items-center sm:p-6" role="presentation">
      <button
        type="button"
        className="absolute inset-0 bg-[color-mix(in_srgb,var(--heading)_45%,transparent)] backdrop-blur-[2px]"
        aria-label="Close dialog"
        onClick={onClose}
      />
      <aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className={cn(
          "relative z-10 flex h-[100dvh] w-full flex-col overflow-hidden bg-surface shadow-[var(--shadow-lg)] sm:h-auto sm:max-h-[min(92vh,820px)] sm:rounded-[var(--radius-2xl)] sm:border sm:border-[var(--line)]",
          wide
            ? "rc-drawer-panel rc-drawer-panel-wide sm:max-w-[680px]"
            : "rc-drawer-panel sm:max-w-[480px]",
        )}
      >
        <header className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5 sm:pt-3">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-lg font-semibold text-heading sm:text-2xl">
              {title}
            </h2>
            {description ? (
              <p id={descId} className="mt-0.5 text-xs text-muted sm:mt-1 sm:text-sm">
                {description}
              </p>
            ) : null}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-muted transition hover:bg-paper-2 hover:text-heading focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-5 sm:pb-3">{children}</div>
      </aside>
    </div>
  );
}
