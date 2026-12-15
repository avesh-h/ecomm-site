import Link from "next/link";
import { AutoCloseMenu } from "@/components/auto-close-menu";
import { BrandMark } from "@/components/brand-mark";
import { getSiteWhatsapp } from "@/lib/catalog";
import { waDigits } from "@/lib/phone";
import { site } from "@/lib/site";
import { getMenu } from "@/lib/site-content";
import { MenuLink } from "./menu-link";
import { OfflineNotice } from "./pwa";
import { ThemeToggle } from "./theme-toggle";

const iconBtn = "inline-flex size-11 items-center justify-center text-ink-soft transition-colors duration-500 hover:text-ink";

function SearchIcon() {
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 5 5" strokeLinecap="round" />
    </svg>
  );
}

function WhatsAppIcon() {
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
      <path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8L4 20Z" />
      <path d="M9.2 8.6c.2-.5.6-.5.9-.5h.4c.2 0 .4 0 .5.4l.6 1.4c.1.2 0 .4-.1.6l-.4.5c-.1.1-.2.3 0 .5.5.9 1.3 1.7 2.2 2.2.2.1.4.1.5 0l.5-.6c.2-.2.4-.2.6-.1l1.4.6c.3.1.4.3.4.5v.4c0 .3-.1.7-.5.9-.5.3-1.2.5-2 .3-1.6-.4-3.9-2.7-4.3-4.3-.2-.8 0-1.4.3-1.9Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export async function Header() {
  // The menu links come from Admin → Content → Header menu (D39).
  const [links, siteWhatsapp] = await Promise.all([getMenu("header"), getSiteWhatsapp()]);
  // The site default number from Admin → Settings (hidden if none is set).
  const whatsapp = siteWhatsapp ? `https://wa.me/${waDigits(siteWhatsapp)}` : null;

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/85 backdrop-blur-md transition-colors duration-[900ms]">
      <div className="mx-auto grid h-16 max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center px-5 sm:px-8 lg:h-20 lg:px-12">
        {/* Desktop navigation */}
        <nav aria-label="Main" className="hidden items-center gap-x-8 gap-y-1 lg:flex lg:flex-wrap">
          {links.map((l) => (
            <MenuLink key={l.id} href={l.href} className="eyebrow link-quiet hover:text-ink">
              {l.label}
            </MenuLink>
          ))}
        </nav>

        {/* Mobile navigation — works without JavaScript; with it, closes on a tap, outside tap or Escape */}
        <AutoCloseMenu
          className="group lg:hidden"
          backdrop="menu-backdrop absolute inset-x-0 top-16 h-[100dvh] bg-ink/25"
        >
          <summary className="eyebrow -ml-3 flex min-h-11 min-w-11 cursor-pointer list-none items-center px-3 [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Menu</span>
            <span className="hidden group-open:inline">Close</span>
          </summary>
          <nav
            aria-label="Main"
            className="settle absolute inset-x-0 top-16 z-10 max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-line bg-paper px-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-8"
          >
            <ul className="flex flex-col gap-3">
              {links.map((l) => (
                <li key={l.id}>
                  <MenuLink href={l.href} className="block py-1 font-serif text-3xl font-light">
                    {l.label}
                  </MenuLink>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex items-center gap-6 border-t border-line pt-6">
              <Link href="/search" className="eyebrow inline-flex min-h-11 items-center">Search</Link>
              <ThemeToggle />
            </div>
          </nav>
        </AutoCloseMenu>

        <Link href="/" className="inline-flex min-h-11 items-center gap-2.5 font-serif text-2xl font-light tracking-[0.18em] lg:gap-3 lg:text-[28px]" aria-label={`${site.name} — home`}>
          <BrandMark className="hidden h-[18px] w-auto shrink-0 min-[360px]:block lg:h-[21px]" />{/* very small phones: name only, so the menu keeps room */}
          {site.name.toUpperCase()}
        </Link>

        <div className="-mr-3 flex items-center justify-end gap-1 lg:gap-4">
          <Link href="/search" className={iconBtn} aria-label="Search">
            <SearchIcon />
          </Link>
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={iconBtn} aria-label="Chat with us on WhatsApp">
              <WhatsAppIcon />
            </a>
          )}
          <span className="hidden lg:inline-flex"><ThemeToggle /></span>
        </div>
      </div>
      <OfflineNotice />
    </header>
  );
}
