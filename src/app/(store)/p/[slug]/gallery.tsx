"use client";

import { useEffect, useRef, useState } from "react";
import { ProductPlate } from "@/components/store/product-plate";
import type { ProductImage } from "@/lib/catalog";

/**
 * Product photos: swipe row on phones, stacked grid on desktop.
 * Photos 1–2 render straight away (1 is the main photo, 2 peeks in on phones). Photos 3+ show
 * their soft colour first and load only when the shopper swipes close to them — browsers would
 * otherwise fetch every photo in a sideways row immediately. On desktop the row isn't
 * scrollable, so they render at once and the browser's normal lazy loading handles them.
 */
export function ProductGallery({ images }: { images: ProductImage[] }) {
  const row = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(2); // photos [0, ready) are rendered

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

  return (
    <div
      ref={row}
      className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 sm:-mx-8 sm:px-8 lg:col-span-7 lg:mx-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden"
    >
      {images.map((image, i) => (
        <div
          key={image.id}
          data-index={i}
          className={`w-[82%] shrink-0 snap-center lg:w-auto ${i === 0 ? "lg:col-span-2" : ""}`}
        >
          <ProductPlate
            image={i < ready ? image : { ...image, src: null }}
            priority={i === 0}
            sizes={i === 0 ? "(min-width: 1024px) 58vw, 82vw" : "(min-width: 1024px) 29vw, 82vw"}
          />
        </div>
      ))}
    </div>
  );
}
