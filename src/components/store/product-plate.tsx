import type { ProductImage } from "@/lib/catalog";

/**
 * Product image frame (4:5). Until real photography exists, demo products render a
 * soft colour "plate" — a toned backdrop with a gentle light falloff — so layouts can be
 * reviewed honestly. Real images (Phase 2) render here through next/image.
 */
export function ProductPlate({
  image,
  className = "",
  priority = false,
}: {
  image: ProductImage | undefined;
  className?: string;
  priority?: boolean;
}) {
  const tone = image?.tone ?? "#d8d1c4";
  return (
    <div
      className={`relative aspect-[4/5] overflow-hidden bg-paper-deep ${className}`}
      data-priority={priority || undefined}
    >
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
    </div>
  );
}
