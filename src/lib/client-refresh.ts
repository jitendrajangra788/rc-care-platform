/** Event dispatched by reloadAfterSave; DashboardShell handles it with a soft router refresh. */
export const RELOAD_AFTER_SAVE_EVENT = "rc-reload-after-save";

export type ReloadAfterSaveDetail = { href?: string };

/**
 * Refresh the current screen after a save. Inside the dashboard this uses a
 * soft Next.js router refresh/navigation (fast — no full page reload). If no
 * dashboard shell is listening, it falls back to a hard navigation.
 */
export function reloadAfterSave(href?: string, delayMs = 0) {
  if (typeof window === "undefined") return;
  const go = () => {
    const handled = !window.dispatchEvent(
      new CustomEvent<ReloadAfterSaveDetail>(RELOAD_AFTER_SAVE_EVENT, {
        detail: { href },
        cancelable: true,
      }),
    );
    if (handled) return;
    if (href) {
      window.location.assign(href);
      return;
    }
    window.location.reload();
  };
  if (delayMs > 0) window.setTimeout(go, delayMs);
  else go();
}

/** Delay that lets a success chime + short voice phrase finish before reload. */
export const ANNOUNCE_RELOAD_MS = 2800;
