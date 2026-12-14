import type { Metadata } from "next";
import { SavedPages, TryAgain } from "./saved-pages";

// Shown by the service worker (public/sw.js) when there is no internet and the page wasn't saved.
// Never indexed; not in the sitemap. Fully static so the app can keep a copy of it.
export const metadata: Metadata = { title: "You’re offline", robots: { index: false, follow: false } };
export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <div className="mx-auto max-w-xl px-6 pb-24 pt-20 text-center lg:pt-28">
      <p className="eyebrow">No connection</p>
      <h1 className="mt-4 font-serif text-5xl font-light">You’re offline.</h1>
      <p className="mt-5 text-ink-soft">
        This page isn’t saved on this device yet. Check your internet and try again, or open a page you’ve already seen.
      </p>
      <div className="mt-8 flex justify-center">
        <TryAgain />
      </div>
      <SavedPages />
    </div>
  );
}
