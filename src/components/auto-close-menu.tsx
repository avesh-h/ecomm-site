"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * A `<details>` drop-down menu that also closes itself. It still opens and closes without
 * JavaScript (the server renders a plain `<details>`); with JavaScript it also closes when:
 *  - a link inside it is tapped (even a link to the page you're already on),
 *  - the page changes (e.g. browser Back),
 *  - you tap anywhere outside it (or on the dimmed backdrop),
 *  - you press Escape (focus goes back to the Menu button).
 *
 * The first child must be the `<summary>`. `backdrop` is the class list of an optional
 * dimmed layer shown behind the open panel: it catches the outside tap so it can't
 * accidentally press a product underneath.
 */
export function AutoCloseMenu({ className, backdrop, children }: { className?: string; backdrop?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);

  useEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const close = () => { menu.open = false; };
    const onPointerDown = (e: PointerEvent) => {
      if (menu.open && !menu.contains(e.target as Node)) close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !menu.open) return;
      close();
      menu.querySelector("summary")?.focus();
    };
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element;
      if (target.closest("a[href], [data-menu-backdrop]")) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    menu.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      menu.removeEventListener("click", onClick);
    };
  }, []);

  return (
    <details ref={ref} className={className}>
      {children}
      {backdrop && <div aria-hidden data-menu-backdrop className={backdrop} />}
    </details>
  );
}
