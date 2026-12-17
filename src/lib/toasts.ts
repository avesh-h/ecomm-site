/*
 * Short messages ("toasts") shown after an admin action.
 *
 * Server actions redirect with `?toast=<code>`; the <Toaster> shows the matching text below and
 * then removes the code from the address bar. Only these fixed texts can ever be shown, so a
 * hand-made link can't put arbitrary words on screen.
 */
export type ToastTone = "ok" | "error";

export const TOASTS = {
  // ✓ success
  saved: { tone: "ok", text: "Saved." },
  "category-deleted": { tone: "ok", text: "Category deleted." },
  "product-deleted": { tone: "ok", text: "Product deleted." },
  "status-saved": { tone: "ok", text: "Status updated." },
  "section-shown": { tone: "ok", text: "Section is now shown on the home page." },
  "section-hidden": { tone: "ok", text: "Section hidden. It’s kept here, but visitors won’t see it." },
  "section-deleted": { tone: "ok", text: "Section deleted." },
  "inquiry-deleted": { tone: "ok", text: "Deleted, with its notes and history." },
  "inquiries-deleted": { tone: "ok", text: "Selected items deleted, with their notes and history." },
  "switched-to-order": { tone: "ok", text: "Switched to an order. Status is now Confirmed." },
  "margin-applied": { tone: "ok", text: "Margin saved and prices updated. The website shows them within about a minute." },
  "margin-saved": { tone: "ok", text: "Margin saved. No prices needed to change." },
  "source-deleted": { tone: "ok", text: "Source removed." },
  "link-saved": { tone: "ok", text: "Link saved. It shows on the website within about a minute." },
  "link-shown": { tone: "ok", text: "Link is now shown on the website." },
  "link-hidden": { tone: "ok", text: "Link hidden. It’s kept here, but visitors won’t see it." },
  "link-deleted": { tone: "ok", text: "Link deleted." },
  "access-off": { tone: "ok", text: "Access turned off. They’ve been signed out everywhere." },
  "access-on": { tone: "ok", text: "Access turned back on. They can sign in with their existing password." },
  "password-updated": { tone: "ok", text: "Your password has been changed." },
  // ✕ problems
  "partly-saved": { tone: "error", text: "The product was saved, but some photos, categories or variants didn’t. Please check them and save again." },
  "nothing-deleted": { tone: "error", text: "Nothing was deleted. They may already be gone, or you don’t have permission." },
  "needs-photo": { tone: "error", text: "Add at least one photo before making this product live." },
  "status-failed": { tone: "error", text: "Couldn’t change the status. Please try again." },
  "status-wrong-type": { tone: "error", text: "That status doesn’t fit this item (orders and inquiries have different steps). Please reload the page." },
  "already-order": { tone: "error", text: "This is already an order." },
  "move-failed": { tone: "error", text: "Couldn’t move the category. Please try again." },
  "link-move-failed": { tone: "error", text: "Couldn’t move the link. Please try again." },
  "margin-stale": { tone: "error", text: "Something changed since the preview, so nothing was saved. Check the new preview and apply again." },
  "margin-failed": { tone: "error", text: "Couldn’t change the margin. Nothing was changed. Please try again." },
  "delete-failed": { tone: "error", text: "Couldn’t delete it. Please try again." },
  "access-failed": { tone: "error", text: "Couldn’t change their access. Nothing was changed. Please try again." },
  "not-found": { tone: "error", text: "That item no longer exists. It may have been deleted in another tab." },
  "bad-request": { tone: "error", text: "Something about that request wasn’t right. Please reload the page and try again." },
} as const satisfies Record<string, { tone: ToastTone; text: string }>;

export type ToastCode = keyof typeof TOASTS;

export function isToastCode(v: unknown): v is ToastCode {
  return typeof v === "string" && Object.hasOwn(TOASTS, v);
}

/** `/admin/x` + "saved" → `/admin/x?toast=saved` (keeps any existing query). */
export function withToast(path: string, code: ToastCode) {
  const [base, query = ""] = path.split("?");
  const p = new URLSearchParams(query);
  p.set("toast", code);
  return `${base}?${p.toString()}`;
}
