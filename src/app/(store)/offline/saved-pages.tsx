"use client";

import { useEffect, useState } from "react";

/** Reloads the page the visitor wanted (the address bar still shows it). */
export function TryAgain() {
  return (
    <button type="button" className="btn btn-solid" onClick={() => window.location.reload()}>
      Try again
    </button>
  );
}

interface Saved { href: string; title: string }

/**
 * Pages this phone has already saved (the service worker's "saar-pages-*" cache), newest first.
 * Plain <a> links on purpose (not <Link>): a full page load lets the service worker answer from the saved copy.
 */
export function SavedPages() {
  const [pages, setPages] = useState<Saved[]>([]);

  useEffect(() => {
    if (!("caches" in window)) return;
    let alive = true;
    (async () => {
      const name = (await caches.keys()).find((k) => k.startsWith("saar-pages-"));
      if (!name) return;
      const cache = await caches.open(name);
      const found: Saved[] = [];
      for (const req of [...(await cache.keys())].reverse()) {
        const url = new URL(req.url);
        if (url.origin !== window.location.origin || url.pathname === "/offline") continue;
        const html = (await (await cache.match(req))?.text()) ?? "";
        const raw = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? url.pathname;
        const full = new DOMParser().parseFromString(raw, "text/html").documentElement.textContent?.trim() || url.pathname;
        // "Slow Rooms · Saar" → "Slow Rooms"; the home page → "Home".
        const title = url.pathname === "/" ? "Home" : full.replace(/\s+·\s+[^·]+$/, "");
        found.push({ href: url.pathname, title });
        if (found.length >= 12) break;
      }
      if (alive) setPages(found);
    })().catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!pages.length) return null;
  return (
    <section aria-labelledby="h-saved" className="mt-16 text-left">
      <h2 id="h-saved" className="eyebrow text-center">Saved on this device</h2>
      <ul className="mt-5 divide-y divide-line border-y border-line">
        {pages.map((p) => (
          <li key={p.href}>
            <a href={p.href} className="flex min-h-12 items-center justify-between gap-4 py-3 text-[15px] link-quiet">
              <span className="truncate">{p.title}</span>
              <span aria-hidden className="text-ink-faint">→</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
