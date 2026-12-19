/** Force the current admin screen to reload saved records after a write. */
export function reloadAfterSave(href?: string, delayMs = 0) {
  if (typeof window === "undefined") return;
  const go = () => {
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
