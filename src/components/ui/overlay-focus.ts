const FIELD_SELECTOR =
  'input:not([type="hidden"]):not([type="file"]):not([disabled]), textarea:not([disabled]), select:not([disabled])';

/** Move focus into an overlay once. Never steal it back while the user is typing. */
export function focusOverlay(
  container: HTMLElement | null,
  fallback: HTMLElement | null,
) {
  if (container) {
    const active = document.activeElement;
    if (active instanceof HTMLElement && container.contains(active)) return;
    const field = container.querySelector<HTMLElement>(FIELD_SELECTOR);
    if (field) {
      field.focus();
      return;
    }
  }
  fallback?.focus();
}
