"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { publicEnv } from "@/lib/env.public";

/**
 * "Share" row on the product page: WhatsApp, Instagram and Copy link.
 *
 * - WhatsApp: a wa.me link with the product name + page address. It opens the WhatsApp app on
 *   phones and WhatsApp Web / Desktop on computers.
 * - Instagram has no "share this link" web address. On phones and tablets we open the phone's
 *   own share sheet, which lists Instagram (Direct, Stories). On computers we copy the link and
 *   open Instagram's messages in a new tab, so it can be pasted straight into a chat.
 * - Copy link: copies the page address. It also works on plain-http test addresses, where the
 *   modern clipboard API isn't available.
 *
 * The address is whatever site the visitor is on (production, Vercel review or local), without
 * any ?query or #hash.
 */

const noop = () => () => {};

function WhatsAppIcon() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
      <path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8L4 20Z" />
      <path d="M9.2 8.6c.2-.5.6-.5.9-.5h.4c.2 0 .4 0 .5.4l.6 1.4c.1.2 0 .4-.1.6l-.4.5c-.1.1-.2.3 0 .5.5.9 1.3 1.7 2.2 2.2.2.1.4.1.5 0l.5-.6c.2-.2.4-.2.6-.1l1.4.6c.3.1.4.3.4.5v.4c0 .3-.1.7-.5.9-.5.3-1.2.5-2 .3-1.6-.4-3.9-2.7-4.3-4.3-.2-.8 0-1.4.3-1.9Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" />
      <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

/** Copy text to the clipboard; falls back to the older method on non-secure (http) pages. */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the older method
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

const btn =
  "inline-flex size-11 cursor-pointer items-center justify-center border border-line text-ink-soft transition-colors duration-500 hover:border-ink hover:text-ink";

export function ShareButtons({ path, productName }: { path: string; productName: string }) {
  // The real address in the browser; the production address while rendering on the server.
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => publicEnv.NEXT_PUBLIC_SITE_URL);
  const url = new URL(path, origin).toString();
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${productName}\n${url}`)}`;

  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const say = (text: string, markCopied = false) => {
    clearTimeout(timer.current);
    setMessage(text);
    setCopied(markCopied);
    timer.current = setTimeout(() => { setMessage(""); setCopied(false); }, 3000);
  };

  const copy = async () => {
    if (await copyText(url)) say("Link copied", true);
    else say("Couldn’t copy — press and hold the address bar to copy");
  };

  const instagram = async () => {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (touch && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: productName, text: productName, url });
        return;
      } catch (e) {
        if ((e as DOMException)?.name === "AbortError") return; // they closed the share sheet
        // anything else: fall back to copy + open Instagram
      }
    }
    const ok = await copyText(url);
    window.open("https://www.instagram.com/direct/inbox/", "_blank", "noopener,noreferrer");
    say(ok ? "Copied — paste in Instagram" : "Copy the page address to paste in Instagram", ok);
  };

  return (
    <div className="flex h-11 items-center justify-between gap-4" data-share>
      <p className="eyebrow min-w-0" aria-live="polite">
        {message ? <span className="block text-xs normal-case leading-tight tracking-normal text-ink">{message}</span> : "Share"}
      </p>
      <div className="flex shrink-0 items-center gap-2">
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={btn} aria-label="Share on WhatsApp" title="Share on WhatsApp">
          <WhatsAppIcon />
        </a>
        <button type="button" onClick={instagram} className={btn} aria-label="Share on Instagram" title="Share on Instagram">
          <InstagramIcon />
        </button>
        <button type="button" onClick={copy} className={btn} aria-label={copied ? "Link copied" : "Copy link"} title="Copy link">
          {copied ? <CheckIcon /> : <LinkIcon />}
        </button>
      </div>
    </div>
  );
}
