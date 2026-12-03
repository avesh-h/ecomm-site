"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Calm "something went wrong" panel used by the error pages (never shows technical details). */
export function ErrorView({ error, retry, home, homeLabel }: { error: unknown; retry: () => void; home: string; homeLabel: string }) {
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  useEffect(() => console.error(error), [error]);

  return (
    <div role="alert" className="settle mx-auto flex max-w-xl flex-col items-center gap-6 px-6 py-24 text-center">
      <p className="eyebrow">{offline ? "No connection" : "Something went wrong"}</p>
      <h1 className="font-serif text-4xl font-light lg:text-5xl">
        {offline ? "You seem to be offline." : "We couldn’t load this just now."}
      </h1>
      <p className="text-ink-soft">
        {offline ? "Check your internet connection, then try again." : "It’s usually temporary. Please try again in a moment."}
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => retry()} className="btn btn-solid">Try again</button>
        <Link href={home} className="btn btn-ghost">{homeLabel}</Link>
      </div>
      {digest && <p className="text-xs text-ink-faint">Reference: {digest}</p>}
    </div>
  );
}
