"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { ProductImage } from "@/lib/catalog";

/** Full-screen photo viewer (native <dialog>: Esc / Back-gesture close it, focus is trapped). */
export function PhotoViewer({
  images, start, productName, onClose,
}: { images: ProductImage[]; start: number; productName: string; onClose: () => void }) {
  const ZOOM = 2.5;
  const dialog = useRef<HTMLDialogElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const zoomBox = useRef<HTMLDivElement | null>(null);
  const [current, setCurrent] = useState(start);
  // Where to zoom in: the tapped point, as fractions of the photo (0–1). null = not zoomed.
  const [zoom, setZoom] = useState<{ fx: number; fy: number } | null>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    d.showModal();
    document.documentElement.style.overflow = "hidden"; // no page scrolling behind the viewer
    track.current?.scrollTo({ left: start * track.current.clientWidth, behavior: "instant" as ScrollBehavior });
    return () => { document.documentElement.style.overflow = ""; };
  }, [start]);

  // After zooming in, scroll so the tapped point is in the middle of the screen.
  useEffect(() => {
    const box = zoomBox.current;
    if (!zoom || !box) return;
    box.scrollTo({
      left: zoom.fx * box.scrollWidth - box.clientWidth / 2,
      top: zoom.fy * box.scrollHeight - box.clientHeight / 2,
      behavior: "instant" as ScrollBehavior,
    });
  }, [zoom]);

  function onScroll() {
    const t = track.current;
    if (!t) return;
    const i = Math.round(t.scrollLeft / t.clientWidth);
    if (i !== current) { setCurrent(i); setZoom(null); }
  }

  function toggleZoom(e: React.MouseEvent<HTMLButtonElement>) {
    if (zoom) return setZoom(null);
    // The 4:5 photo is centred inside the button ("contain"): work out where on the PHOTO the tap was.
    const r = e.currentTarget.getBoundingClientRect();
    const w = Math.min(r.width, r.height * 0.8), h = w * 1.25;
    const fx = (e.clientX - r.left - (r.width - w) / 2) / w;
    const fy = (e.clientY - r.top - (r.height - h) / 2) / h;
    setZoom({ fx: Math.min(1, Math.max(0, fx)), fy: Math.min(1, Math.max(0, fy)) });
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label={`${productName} photos`}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none bg-paper p-0 text-ink backdrop:bg-paper"
    >
      <div className="flex h-dvh flex-col">
        <div className="flex items-center justify-between px-3 pt-[env(safe-area-inset-top)]">
          <p className="eyebrow px-2" aria-live="polite">{current + 1} / {images.length}</p>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close photos"
            className="inline-flex size-12 items-center justify-center text-2xl font-light">
            ✕
          </button>
        </div>
        <div
          ref={track}
          onScroll={onScroll}
          className={`flex min-h-0 flex-1 snap-x snap-mandatory [&::-webkit-scrollbar]:hidden ${zoom ? "overflow-hidden" : "overflow-x-auto"}`}
        >
          {images.map((img, i) => {
            const zoomed = zoom !== null && i === current;
            return (
              <div
                key={img.id}
                ref={zoomed ? zoomBox : undefined}
                className={`relative h-full w-full shrink-0 snap-center [&::-webkit-scrollbar]:hidden ${zoomed ? "overflow-auto" : "overflow-hidden"}`}
              >
                <button
                  type="button"
                  onClick={(e) => i === current && toggleZoom(e)}
                  aria-label={zoomed ? "Zoom out" : "Zoom in"}
                  className={`relative block ${zoomed ? "aspect-[4/5] cursor-zoom-out" : "size-full cursor-zoom-in"}`}
                  style={{ touchAction: "pan-x pan-y pinch-zoom", ...(zoomed && { width: `${ZOOM * 100}%` }) }}
                >
                  {img.src && Math.abs(i - current) <= 1 && (
                    <Image src={img.src} alt={img.alt} fill sizes={zoomed ? "250vw" : "100vw"} className="object-contain" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
        <p className="px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 text-center text-xs text-ink-faint">
          {zoom ? "Drag to look around · tap to zoom out" : "Tap the photo to zoom · swipe for more"}
        </p>
      </div>
    </dialog>
  );
}
