import Link from "next/link";
import type { Product } from "@/lib/catalog";
import { availabilityLabel } from "@/lib/format";
import { Price } from "./price";
import { ProductPlate } from "./product-plate";

export function ProductCard({ product, index = 0, priority = false }: { product: Product; index?: number; priority?: boolean }) {
  const secondImage = product.images[1];
  return (
    <article data-reveal={priority ? undefined : ""} data-reveal-delay={String((index % 4) * 120)}>
      <Link href={`/p/${product.slug}`} className="group block">
        <div className="relative">
          <ProductPlate image={product.images[0]} priority={priority} />
          {/* Second photo on hover — only on devices that CAN hover (mouse). Hidden lazy images are
              never downloaded, so phones don't pay for a photo they can't see. */}
          {secondImage && (
            <div className="absolute inset-0 hidden opacity-0 transition-opacity duration-[1400ms] ease-[var(--ease-soft)] group-hover:opacity-100 [@media(hover:hover)]:block">
              <ProductPlate image={secondImage} />
            </div>
          )}
          {product.availability !== "in_stock" && (
            <span className="eyebrow absolute left-3 top-3 bg-paper/85 px-2 py-1 backdrop-blur">
              {availabilityLabel[product.availability]}
            </span>
          )}
        </div>
        {/* Name above price: never collides, even in the narrow 2-column mobile grid. */}
        <h3 className="mt-5 font-serif text-lg font-normal leading-snug sm:text-xl">
          <span className="link-quiet">{product.name}</span>
        </h3>
        <Price product={product} className="mt-1 block text-sm text-ink-soft" />
        {product.shortDescription && (
          <p className="mt-1.5 line-clamp-1 hidden text-sm text-ink-faint sm:block">{product.shortDescription}</p>
        )}
      </Link>
    </article>
  );
}

/** `priorityCount`: the first cards are visible straight away on phones — load their photos first. */
export function ProductGrid({ products, priorityCount = 0 }: { products: Product[]; priorityCount?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-14 sm:gap-x-6 lg:grid-cols-3 lg:gap-x-8 lg:gap-y-20 xl:grid-cols-4">
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} index={i} priority={i < priorityCount} />
      ))}
    </div>
  );
}
