"use client";

/*
 * Last-resort error page (if even the main layout fails). It replaces the whole document, so
 * site styles aren't loaded: keep it self-contained and plain. Follows the device's light/dark.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "Georgia, serif", background: "Canvas", color: "CanvasText", colorScheme: "light dark" }}>
        <title>Something went wrong</title>
        <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
          <div>
            <p style={{ letterSpacing: "0.2em", fontSize: 11, textTransform: "uppercase", opacity: 0.6 }}>Something went wrong</p>
            <h1 style={{ fontWeight: 300, fontSize: 36, margin: "16px 0" }}>We couldn’t load this just now.</h1>
            <p style={{ opacity: 0.7 }}>Please try again in a moment.</p>
            <p style={{ marginTop: 24, display: "flex", gap: 12, justifyContent: "center" }}>
              <button type="button" onClick={() => retry()} style={{ padding: "12px 24px", border: "1px solid currentColor", background: "transparent", color: "inherit", cursor: "pointer" }}>
                Try again
              </button>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the router may be broken here */}
              <a href="/" style={{ padding: "12px 24px", color: "inherit" }}>Home</a>
            </p>
          </div>
        </main>
      </body>
    </html>
  );
}
