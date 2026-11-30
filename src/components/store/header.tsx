import Link from "next/link";
import { getTopCategories } from "@/lib/catalog";
import { site } from "@/lib/site";
import { ThemeToggle } from "./theme-toggle";

export async function Header() {
  const categories = await getTopCategories();

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/85 backdrop-blur-md transition-colors duration-[900ms]">
      <div className="mx-auto grid h-16 max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center px-5 sm:px-8 lg:h-20 lg:px-12">
        {/* Desktop navigation */}
        <nav aria-label="Categories" className="hidden items-center gap-8 lg:flex">
          {categories.map((c) => (
            <Link key={c.id} href={`/c/${c.path}`} className="eyebrow link-quiet hover:text-ink">
              {c.name}
            </Link>
          ))}
        </nav>

        {/* Mobile navigation — no JavaScript needed */}
        <details className="group lg:hidden">
          <summary className="eyebrow cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Menu</span>
            <span className="hidden group-open:inline">Close</span>
          </summary>
          <nav
            aria-label="Categories"
            className="settle absolute inset-x-0 top-16 border-b border-line bg-paper px-5 pb-10 pt-6 sm:px-8"
          >
            <ul className="flex flex-col gap-5">
              {categories.map((c) => (
                <li key={c.id}>
                  <Link href={`/c/${c.path}`} className="font-serif text-3xl font-light">
                    {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </details>

        <Link href="/" className="font-serif text-2xl font-light tracking-[0.18em] lg:text-[28px]" aria-label={`${site.name} — home`}>
          {site.name.toUpperCase()}
        </Link>

        <div className="flex items-center justify-end gap-6">
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
