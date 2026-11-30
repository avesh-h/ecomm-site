import Link from "next/link";

export function Breadcrumbs({ items }: { items: { name: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="eyebrow flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]">
        {items.map((item, i) => (
          <li key={i} className="flex items-center gap-3">
            {i > 0 && <span aria-hidden className="text-ink-faint">/</span>}
            {item.href ? (
              <Link href={item.href} className="link-quiet">{item.name}</Link>
            ) : (
              <span aria-current="page" className="text-ink">{item.name}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
