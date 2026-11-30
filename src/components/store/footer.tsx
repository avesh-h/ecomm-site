import Link from "next/link";
import { getTopCategories } from "@/lib/catalog";
import { site } from "@/lib/site";

export async function Footer() {
  const categories = await getTopCategories();
  return (
    <footer className="mt-32 border-t border-line">
      <div className="mx-auto grid max-w-[1440px] gap-14 px-5 py-20 sm:px-8 md:grid-cols-[2fr_1fr_1fr] lg:px-12">
        <div data-reveal>
          <p className="font-serif text-3xl font-light leading-snug md:max-w-sm">{site.tagline}</p>
          <p className="mt-6 max-w-sm text-ink-soft">
            Questions about sizing, fabric or availability? Every product has a WhatsApp button —
            hum jaldi reply karte hain.
          </p>
        </div>
        <div data-reveal data-reveal-delay="150">
          <p className="eyebrow mb-5">Shop</p>
          <ul className="space-y-3">
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/c/${c.path}`} className="link-quiet">{c.name}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div data-reveal data-reveal-delay="300">
          <p className="eyebrow mb-5">Collections</p>
          <ul className="space-y-3">
            <li><Link href="/edits/wedding-season" className="link-quiet">Wedding Season</Link></li>
            <li><Link href="/edits/slow-rooms" className="link-quiet">Slow Rooms</Link></li>
          </ul>
        </div>
      </div>
      <div className="mx-auto flex max-w-[1440px] flex-wrap justify-between gap-4 border-t border-line px-5 py-6 text-xs text-ink-faint sm:px-8 lg:px-12">
        <p>© {new Date().getFullYear()} {site.name}. Prices in ₹, inclusive of all taxes.</p>
        <p>Made in India</p>
      </div>
    </footer>
  );
}
