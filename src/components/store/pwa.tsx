"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

/**
 * Turns on the app part of the PWA (D36): registers /public/sw.js on the storefront.
 * Only in production builds — in `next dev` a service worker would fight hot reload.
 * `updateViaCache: "none"` makes the browser always check for a newer sw.js.
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const register = () => navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    // Wait for the page to finish loading so the first visit isn't slowed down.
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  return null;
}

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * A thin line under the header when the page may be out of date: the phone is offline, or this
 * page is a saved copy the service worker served because the internet didn't answer
 * (it stamps <html data-saved-copy="/path">; ignored once you move to another page online).
 */
export function OfflineNotice() {
  const pathname = usePathname();
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const savedCopy = useSyncExternalStore(subscribe, () => document.documentElement.dataset.savedCopy ?? "", () => "");
  if (online && savedCopy !== pathname) return null;
  return (
    <p role="status" className="border-t border-line/70 px-5 py-2 text-center text-xs text-ink-soft" data-testid="offline-notice">
      You’re offline. Showing saved pages — prices and stock may have changed.
    </p>
  );
}
