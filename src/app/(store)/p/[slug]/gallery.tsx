"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { ProductPlate } from "@/components/store/product-plate";
import type { ProductImage } from "@/lib/catalog";

// The full-screen viewer's code downloads only when a shopper taps a photo (keeps the page light).
const PhotoViewer = dynamic(() => import("./photo-viewer").then((m) => m.PhotoViewer), { ssr: false });

/**
 * Product photos: swipe row with position dots on phones, stacked grid on desktop.
 * Photos 1–2 render straight away (1 is the main photo, 2 peeks in on phones). Photos 3+ show
 * their soft colour first and load only when the shopper swipes close to them.
 * Tapping a photo opens a full-screen viewer: swipe between photos, tap to zoom and drag to look closer.
 */
export function ProductGallery({ images, productName }: { images: ProductImage[]; productName: string }) {
  const row = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(2); // photos [0, ready) are rendered
  const [active, setActive] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);

  useEffect(() => {
    const root = row.current;
    if (!root || images.length <= 2) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const i = Number((e.target as HTMLElement).dataset.index);
          setReady((r) => Math.max(r, i + 2)); // this one and the next
        }
      },
      { root, rootMargin: "0px 10% 0px 10%" }, // when a photo comes into view, prepare the next one too
    );
    root.querySelectorAll("[data-index]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [images.length]);

  // Which photo is in view (for the dots).
  function onScroll() {
    const root = row.current;
    const first = root?.querySelector<HTMLElement>("[data-index]");
    if (!root || !first) return;
    const step = first.offsetWidth + 12;
    setActive(Math.min(images.length - 1, Math.max(0, Math.round(root.scrollLeft / step))));
  }

  return (
    <div className="min-w-0 lg:col-span-7">
      <div
        ref={row}
        onScroll={onScroll}
        className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 sm:-mx-8 sm:px-8 lg:mx-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {images.map((image, i) => (
          <button
            key={image.id}
            type="button"
            data-index={i}
            onClick={() => setViewer(i)}
            aria-label={`View photo ${i + 1} of ${images.length} full screen`}
            className={`block w-[82%] shrink-0 cursor-zoom-in snap-center text-left lg:w-auto ${i === 0 ? "lg:col-span-2" : ""}`}
          >
            <ProductPlate
              image={i < ready ? image : { ...image, src: null }}
              priority={i === 0}
              sizes={i === 0 ? "(min-width: 1024px) 58vw, 82vw" : "(min-width: 1024px) 29vw, 82vw"}
            />
          </button>
        ))}
      </div>

      {images.length > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2 lg:hidden" aria-hidden>
          {images.map((img, i) => (
            <span
              key={img.id}
              className={`h-1 rounded-full transition-all duration-500 ${i === active ? "w-6 bg-ink" : "w-1.5 bg-ink-faint/50"}`}
            />
          ))}
        </div>
      )}

      {viewer !== null && (
        <PhotoViewer images={images} start={viewer} productName={productName} onClose={() => setViewer(null)} />
      )}
    </div>
  );
}

