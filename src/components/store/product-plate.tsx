import Image from "next/image";
import type { ProductImage } from "@/lib/catalog";

/**
 * Image frame (4:5). Shows the photo when there is one, sitting on a soft colour plate
 * that is visible while it loads; products without photos show only the plate.
 * `sizes` tells the browser how wide the image will be so phones download the small file.
 */
export function ProductPlate({
  image,
  className = "",
  priority = false,
  sizes = "(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, 50vw",
}: {
  image: ProductImage | null | undefined;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  const tone = image?.tone ?? "#d8d1c4";
  return (
    <div className={`relative aspect-[4/5] overflow-hidden bg-paper-deep ${className}`}>
      {image?.src ? (
        <Image
          src={image.src}
          alt={image.alt}
          fill
          sizes={sizes}
          // Next.js 16: "priority" is deprecated. For the photos visible first: start at once, at high priority.
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          className="plate-zoom object-cover"
          style={{ backgroundColor: tone }}
        />
      ) : (
        <div
          role="img"
          aria-label={image?.alt ?? ""}
          className="plate-zoom absolute inset-0"
          style={{
            backgroundColor: tone,
            backgroundImage: `radial-gradient(120% 80% at 50% 38%, rgb(255 255 255 / 0.28), transparent 60%),
              radial-gradient(60% 35% at 50% 88%, var(--plate-shade), transparent 70%)`,
          }}
        />
      )}
    </div>
  );
}
