/** Force the current admin screen to reload saved records after a write. */
export function reloadAfterSave(href?: string) {
  if (typeof window === "undefined") return;
  if (href) {
    window.location.assign(href);
    return;
  }
  window.location.reload();
}
