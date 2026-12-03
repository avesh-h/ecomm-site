"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { isToastCode, TOASTS, type ToastTone } from "@/lib/toasts";

/*
 * One small message at the bottom of the screen. Two ways to show one:
 *  - a server action redirects with `?toast=<code>` (see src/lib/toasts.ts), or
 *  - client code calls showToast("text", "ok" | "error").
 * Success fades away after a few seconds; problems stay until closed (or replaced).
 */

interface Toast { id: number; tone: ToastTone; text: string }

const EVENT = "saar:toast";

export function showToast(text: string, tone: ToastTone = "ok") {
  window.dispatchEvent(new CustomEvent<Omit<Toast, "id">>(EVENT, { detail: { text, tone } }));
}

export function Toaster() {
  const params = useSearchParams();
  const [toast, setToast] = useState<Toast | null>(null);
  const seq = useRef(0);

  const show = useCallback((t: Omit<Toast, "id">) => setToast({ ...t, id: ++seq.current }), []);

  // ?toast=<code> from a server-action redirect: show it, then tidy the address bar so a
  // reload doesn't show it again. (Next keeps useSearchParams in sync with replaceState.)
  const code = params.get("toast");
  useEffect(() => {
    if (!code) return;
    if (isToastCode(code)) show({ ...TOASTS[code] });
    const url = new URL(window.location.href);
    url.searchParams.delete("toast");
    const t = setTimeout(() => window.history.replaceState(window.history.state, "", url), 1500);
    return () => clearTimeout(t);
  }, [code, show]);

  useEffect(() => {
    const on = (e: Event) => show((e as CustomEvent<Omit<Toast, "id">>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, [show]);

  useEffect(() => {
    if (!toast || toast.tone === "error") return;
    const t = setTimeout(() => setToast((cur) => (cur?.id === toast.id ? null : cur)), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-4 sm:bottom-4">
      {/* Two always-present live regions so screen readers announce changes reliably. */}
      <div role="status" aria-live="polite" className="contents">
        {toast?.tone === "ok" && <ToastCard key={toast.id} toast={toast} onClose={() => setToast(null)} />}
      </div>
      <div role="alert" aria-live="assertive" className="contents">
        {toast?.tone === "error" && <ToastCard key={toast.id} toast={toast} onClose={() => setToast(null)} />}
      </div>
    </div>
  );
}

function ToastCard({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const error = toast.tone === "error";
  return (
    <div
      data-testid="toast"
      className={`settle pointer-events-auto flex w-full max-w-md items-start gap-4 border bg-paper px-5 py-4 text-sm shadow-[0_8px_30px_rgb(0_0_0/0.08)] ${
        error ? "border-red-700/50 text-red-700 dark:text-red-400" : "border-line text-ink"
      }`}
    >
      <span aria-hidden className="mt-px">{error ? "!" : "✓"}</span>
      <p className="flex-1 leading-relaxed">{toast.text}</p>
      <button type="button" onClick={onClose} aria-label="Close message" className="-m-2 grid size-9 shrink-0 place-items-center text-ink-faint hover:text-ink">
        ✕
      </button>
    </div>
  );
}
