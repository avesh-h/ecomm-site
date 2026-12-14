/*
 * Saar service worker (the "app" part of the PWA, decision D36). Plain JS, no build step.
 * Simple guide: docs/HOW-IT-WORKS.md → "The app (PWA)". Rules for changing it: docs/DEVELOPMENT.md.
 *
 * It sits between the page and the internet and decides, per request, where the answer comes from:
 *   - Pages (/, /c/…, /p/…, /edits/…)   NETWORK FIRST → always as fresh as the website.
 *                                        The saved copy is used ONLY when there is no internet.
 *   - /_next/static/* and /icons/*      CACHE FIRST → file names change on every deploy, so a
 *                                        saved copy can never be out of date.
 *   - Catalogue photos (Supabase)       CACHE FIRST → every upload gets a new random name and is
 *                                        never overwritten, so a saved photo can never be wrong.
 *   - Everything else                   NOT TOUCHED: /admin, /api, form posts and server actions
 *                                        (anything not GET), page data requests, other websites.
 *
 * Nothing private is ever saved: the storefront pages are public and the same for everyone.
 * Bump VERSION only to throw away every saved copy (e.g. after changing these rules).
 */

const VERSION = "v1";
const PAGES = `saar-pages-${VERSION}`;
const STATIC = `saar-static-${VERSION}`;
const IMAGES = `saar-images-${VERSION}`;
/** Most entries kept per cache; the oldest are removed first (keeps phone storage small). */
const LIMITS = { [PAGES]: 40, [STATIC]: 150, [IMAGES]: 150 };
const OFFLINE_URL = "/offline";
const PHOTO_PATH = "/storage/v1/object/public/product-images/";

// ---------- install: save the offline page + the home page (where the app opens) and their files ----------
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const pages = await caches.open(PAGES);
      const res = await fetch(OFFLINE_URL, { cache: "reload" });
      if (!res.ok) throw new Error(`offline page: ${res.status}`); // can't work offline without it
      let html = await res.clone().text();
      await pages.put(OFFLINE_URL, res);
      try {
        const home = await fetch("/", { cache: "reload" });
        if (home.ok) {
          html += await home.clone().text();
          await pages.put(self.location.origin + "/", home);
        }
      } catch {
        /* the home page is a nice extra, not required */
      }

      const statics = await caches.open(STATIC);
      const files = new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) ?? []);
      files.add("/icons/icon-192.png");
      await Promise.all(
        [...files].map(async (path) => {
          try {
            const r = await fetch(path);
            if (!r.ok) return;
            await statics.put(path, r.clone());
            // Fonts are listed inside the CSS files, not the HTML.
            if (path.endsWith(".css")) {
              const css = await r.text();
              for (const m of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
                const url = new URL(m[1], self.location.origin + path);
                if (url.origin === self.location.origin && url.pathname.startsWith("/_next/static/")) {
                  await statics.add(url.pathname).catch(() => {});
                }
              }
            }
          } catch {
            /* a missing extra file must not stop the install */
          }
        }),
      );
      // Take over straight away: the rules are safe to switch mid-visit (pages always go to the network).
      await self.skipWaiting();
    })(),
  );
});

// ---------- activate: delete saved copies from older versions ----------
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES, STATIC, IMAGES]);
      for (const key of await caches.keys()) {
        if (key.startsWith("saar-") && !keep.has(key)) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

// ---------- fetch: the rules ----------
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    const p = url.pathname;
    if (p === "/admin" || p.startsWith("/admin/") || p.startsWith("/api/")) return; // never touched
    if (req.mode === "navigate") return event.respondWith(page(event, url));
    if (p.startsWith("/_next/static/") || p.startsWith("/icons/")) return event.respondWith(cacheFirst(event, req, STATIC));
    return; // page data (RSC), sitemap, robots, manifest… straight to the network
  }

  if (url.protocol === "https:" && url.hostname.endsWith(".supabase.co") && url.pathname.startsWith(PHOTO_PATH)) {
    event.respondWith(photo(event, url));
  }
});

/** Pages: the network first; the saved copy (or the offline page) only when there is no internet. */
async function page(event, url) {
  const cache = await caches.open(PAGES);
  const key = url.origin + url.pathname;
  try {
    const res = await fetch(event.request);
    // Save good answers only (not errors, not redirects), and not one-off addresses like
    // /search?q=… so the saved pages stay the ones people actually browse.
    if (res.ok && res.type === "basic" && !res.redirected && !url.search) {
      event.waitUntil(cache.put(key, res.clone()).then(() => trim(PAGES)));
    }
    return res; // includes 404 / 500 pages: the website's own error pages handle those
  } catch {
    const saved = !url.search && (await cache.match(key));
    if (saved) return markSaved(saved, url.pathname);
    return (await cache.match(OFFLINE_URL)) || Response.error();
  }
}

/**
 * Stamps a saved page so it can say "You're offline … prices may have changed" (OfflineNotice in
 * src/components/store/pwa.tsx). Needed because phones on a weak signal often still report "online".
 * The root <html> allows this attribute (suppressHydrationWarning). URL paths never contain quotes.
 */
async function markSaved(res, path) {
  const html = (await res.text()).replace(/<html\b/i, `<html data-saved-copy="${path}"`);
  const headers = new Headers(res.headers);
  headers.delete("content-length");
  return new Response(html, { status: res.status, statusText: res.statusText, headers });
}

/** Files whose name changes when their content changes: a saved copy is always right. */
async function cacheFirst(event, req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) event.waitUntil(cache.put(req, res.clone()).then(() => trim(name)));
  return res;
}

/**
 * Catalogue photos. Asked for with CORS (Supabase allows it) so the browser can see the real size;
 * "opaque" answers would each count as several MB of the phone's storage allowance.
 */
async function photo(event, url) {
  const cache = await caches.open(IMAGES);
  const hit = await cache.match(url.href);
  if (hit) return hit;
  try {
    const res = await fetch(url.href, { mode: "cors", credentials: "omit" });
    if (res.ok) event.waitUntil(cache.put(url.href, res.clone()).then(() => trim(IMAGES)));
    return res;
  } catch {
    return fetch(event.request); // let the browser try its normal way (and show its own error)
  }
}

/** Remove the oldest entries above the limit. */
async function trim(name) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  const extra = keys.length - LIMITS[name];
  for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
}
