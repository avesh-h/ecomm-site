"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { MAX_ORDER_QTY } from "@/lib/admin/inquiry-options";
import { prettyPhone } from "@/lib/phone";
import { submitInquiry, type InquiryState } from "./inquiry-actions";

const input =
  "w-full border border-line bg-transparent px-4 text-[16px] outline-none transition-colors duration-500 focus:border-ink aria-[invalid]:border-red-700";

/**
 * The inquiry sheet (Phase 3, decision D28). Every inquiry is saved; the visitor then either
 * continues on WhatsApp (pre-filled message to the right number) or asks for a call back.
 * Opened by "Place order" (intent "order": adds a quantity picker) or "Ask a question" (D34).
 * Phones: slides up from the bottom. Desktop: a centred window. Native <dialog> (Esc closes).
 */
export function InquirySheet({
  intent, productId, variantId, productName, variantLabel, priceText, unavailable, onClose,
}: {
  intent: "order" | "inquiry";
  productId: string;
  variantId: string | null;
  productName: string;
  variantLabel: string;
  priceText: string;
  unavailable: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [openedAt] = useState(() => Date.now());
  // If the request never reaches us (offline, connection dropped), say so plainly and keep
  // what they typed, instead of the whole page turning into an error screen.
  const [state, action, pending] = useActionState<InquiryState, FormData>(async (prev, fd) => {
    try {
      return await submitInquiry(prev, fd);
    } catch {
      return {
        error: navigator.onLine
          ? "We couldn’t reach our server. Please check your connection and try again."
          : "You seem to be offline. Check your internet connection and try again.",
      };
    }
  }, undefined);
  const [channel, setChannel] = useState<"whatsapp" | "callback">("whatsapp");
  const order = intent === "order";
  const [qty, setQty] = useState(1);
  const [, startTransition] = useTransition();
  const fe = state && "fieldErrors" in state ? state.fieldErrors : undefined;
  const done = state && "ok" in state ? state : null;

  useEffect(() => {
    dialog.current?.showModal();
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = ""; };
  }, []);

  // After a WhatsApp inquiry is saved: phones jump straight into WhatsApp; desktop shows a button
  // (a new tab opened after a delay would be blocked as a pop-up).
  useEffect(() => {
    if (done?.waUrl && window.matchMedia("(pointer: coarse)").matches) window.location.assign(done.waUrl);
  }, [done]);

  function send(channel: "whatsapp" | "callback") {
    const fd = new FormData(form.current!);
    fd.set("channel", channel);
    setChannel(channel);
    startTransition(() => action(fd));
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onCancel={(e) => { if (pending) e.preventDefault(); }} // Esc can't close it mid-send (the reference would be lost)
      aria-labelledby="inq-title"
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto bg-paper p-0 text-ink backdrop:bg-ink/40 backdrop:backdrop-blur-[2px] sm:m-auto sm:max-w-lg"
    >
      <div className="px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5 sm:px-8 sm:pb-8 sm:pt-7">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="eyebrow">{order ? "Place your order" : unavailable ? "Ask when it’s back" : "Ask about this piece"}</p>
            <h2 id="inq-title" className="mt-2 font-serif text-2xl font-light leading-tight">{productName}</h2>
            <p className="mt-1 text-sm text-ink-soft">{[variantLabel, priceText].filter(Boolean).join(" · ")}</p>
          </div>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" disabled={pending}
            className="-mr-3 -mt-2 inline-flex size-11 shrink-0 items-center justify-center text-2xl font-light disabled:opacity-30">✕</button>
        </div>

        {done ? (
          <div role="status" className="mt-8 space-y-5">
            {done.channel === "callback" ? (
              <>
                <p className="font-serif text-2xl font-light">{done.intent === "order" ? "Order received — we’ll call you soon." : "Thank you — we’ll call you soon."}</p>
                <p className="text-sm text-ink-soft">
                  We’ll call {done.phone ? prettyPhone(done.phone) : "you"}. Your reference is <strong className="font-medium">{done.ref}</strong>.
                </p>
              </>
            ) : (
              <>
                <p className="font-serif text-2xl font-light">Your message is ready.</p>
                <p className="text-sm text-ink-soft">
                  We’ve saved your {done.intent === "order" ? "order" : "inquiry"}. Open WhatsApp and press send{done.intent === "order" ? " to confirm it" : ""}. Reference <strong className="font-medium">{done.ref}</strong>.
                </p>
                {done.waUrl && (
                  <a href={done.waUrl} target="_blank" rel="noopener noreferrer" className="btn btn-solid w-full">Open WhatsApp</a>
                )}
              </>
            )}
            <button type="button" className="btn btn-ghost w-full" onClick={() => dialog.current?.close()}>Done</button>
          </div>
        ) : (
          <form ref={form} className="mt-6 space-y-5" noValidate onSubmit={(e) => { e.preventDefault(); send("whatsapp"); }}>
            <input type="hidden" name="productId" value={productId} />
            <input type="hidden" name="variantId" value={variantId ?? ""} />
            <input type="hidden" name="openedAt" value={openedAt} />
            <input type="hidden" name="intent" value={intent} />
            {/* Spam trap: hidden from people, bots fill it in. */}
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>Company <input name="company" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
            </div>

            {state && "error" in state && state.error && (
              <p role="alert" className="border border-red-700/40 px-4 py-3 text-sm text-red-700 dark:text-red-400">{state.error}</p>
            )}

            {order && (
              <div>
                <label htmlFor="inq-qty" className="eyebrow mb-2 block">Quantity</label>
                <div className="flex h-12 w-40 items-stretch border border-line focus-within:border-ink">
                  <button type="button" aria-label="One less" disabled={qty <= 1}
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="w-12 shrink-0 text-xl font-light disabled:opacity-30">−</button>
                  <input id="inq-qty" name="quantity" type="text" inputMode="numeric" pattern="[0-9]*" maxLength={2}
                    value={qty} aria-invalid={fe?.quantity ? true : undefined}
                    onChange={(e) => { const n = Number.parseInt(e.target.value.replace(/\D/g, ""), 10); setQty(Number.isNaN(n) ? 1 : Math.min(MAX_ORDER_QTY, Math.max(1, n))); }}
                    className="w-full min-w-0 bg-transparent text-center text-[16px] outline-none" />
                  <button type="button" aria-label="One more" disabled={qty >= MAX_ORDER_QTY}
                    onClick={() => setQty((q) => Math.min(MAX_ORDER_QTY, q + 1))}
                    className="w-12 shrink-0 text-xl font-light disabled:opacity-30">+</button>
                </div>
                {fe?.quantity && <p className="mt-2 text-xs text-red-700 dark:text-red-400">{fe.quantity[0]}</p>}
              </div>
            )}
            <div>
              <label htmlFor="inq-phone" className="eyebrow mb-2 block">Your mobile number</label>
              <input id="inq-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98123 45678"
                aria-invalid={fe?.phone ? true : undefined} aria-describedby="inq-phone-hint" className={`${input} h-12`} />
              <p id="inq-phone-hint" className={`mt-2 text-xs ${fe?.phone ? "text-red-700 dark:text-red-400" : "text-ink-faint"}`}>
                {fe?.phone?.[0] ?? "Optional for WhatsApp · needed for a call back"}
              </p>
            </div>
            <div>
              <label htmlFor="inq-name" className="eyebrow mb-2 block">Your name (optional)</label>
              <input id="inq-name" name="name" autoComplete="name" maxLength={120} className={`${input} h-12`} />
            </div>
            <div>
              <label htmlFor="inq-message" className="eyebrow mb-2 block">Message (optional)</label>
              <textarea id="inq-message" name="message" rows={3} maxLength={1000}
                defaultValue={!order && unavailable ? "Please let me know when this is available again." : ""}
                placeholder={order ? "Delivery city, gift wrap, any special request…" : "Size, colour, quantity, delivery city…"} className={`${input} py-3 leading-relaxed`} />
              {fe?.message && <p className="mt-2 text-xs text-red-700 dark:text-red-400">{fe.message[0]}</p>}
            </div>

            <div className="space-y-3 pt-1">
              <button type="submit" className="btn btn-solid w-full" disabled={pending}>
                {pending && channel === "whatsapp" ? "Sending…" : "Continue on WhatsApp"}
              </button>
              <button type="button" className="btn btn-ghost w-full" disabled={pending} onClick={() => send("callback")}>
                {pending && channel === "callback" ? "Sending…" : "Request a call back"}
              </button>
            </div>
            <p className="text-center text-xs text-ink-faint">
              {order ? "No payment now — we confirm price & delivery with you first." : "We only use your number to reply about this inquiry."}
            </p>
          </form>
        )}
      </div>
    </dialog>
  );
}
