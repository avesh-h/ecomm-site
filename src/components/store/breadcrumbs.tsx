import Link from "next/link";

export function Breadcrumbs({ items }: { items: { name: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="eyebrow flex flex-wrap items-center gap-x-2.5 tracking-[0.16em]">
        {items.map((item, i) => (
          <li key={i} className="flex items-center gap-2.5">
            {i > 0 && <span aria-hidden className="text-ink-faint">/</span>}
            {item.href ? (
              // 44 px tall tap area, same look.
              <Link href={item.href} className="inline-flex min-h-11 min-w-11 items-center"><span className="link-quiet">{item.name}</span></Link>
            ) : (
              <span aria-current="page" className="inline-flex min-h-11 items-center text-ink">{item.name}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
