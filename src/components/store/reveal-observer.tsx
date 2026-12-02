"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * One observer for the whole page: any element with `data-reveal` fades and rises in
 * when it scrolls into view. Server components just add the attribute — no extra JS each.
 * `data-reveal-delay="200"` staggers items (ms).
 */
export function RevealObserver() {
  const pathname = usePathname();

  useEffect(() => {
    // Tell the CSS the observer is running (switches off the "show everything after 2.5 s" safety net).
    document.documentElement.classList.add("reveal-on");
    const els = document.querySelectorAll<HTMLElement>("[data-reveal]:not([data-shown])");
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.setAttribute("data-shown", ""));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          const delay = el.dataset.revealDelay;
          if (delay) el.style.setProperty("--reveal-delay", `${delay}ms`);
          el.setAttribute("data-shown", "");
          io.unobserve(el);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pathname]);

  return null;
}
