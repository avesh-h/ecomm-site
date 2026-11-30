import { displayPrice, type Product } from "@/lib/catalog";
import { formatPaise } from "@/lib/format";

/** Respects the admin's per-product price visibility. */
export function Price({ product, className = "" }: { product: Product; className?: string }) {
  if (product.priceMode === "on_request") return <span className={className}>Price on request</span>;
  if (product.priceMode === "hidden") return <span className={className}>Ask on WhatsApp</span>;

  const price = displayPrice(product);
  if (price === null) return null;
  const from = product.variants.some((v) => v.pricePaise !== null && v.pricePaise !== price);
  const compare = product.compareAtPricePaise;

  return (
    <span className={className}>
      {from && "From "}
      {formatPaise(price)}
      {compare && compare > price && (
        <s className="ml-2 text-ink-faint" aria-label={`was ${formatPaise(compare)}`}>
          {formatPaise(compare)}
        </s>
      )}
    </span>
  );
}
