import { site } from "@/lib/site";
import { getFooterContent, getMenu, type MenuLink as Link } from "@/lib/site-content";
import { MenuLink } from "./menu-link";

/** The footer: words and both link columns come from Admin → Content → Footer (D39). */
export async function Footer() {
  const [content, column1, column2] = await Promise.all([getFooterContent(), getMenu("footer_1"), getMenu("footer_2")]);
  const columns = [
    { title: content.column1, links: column1 },
    { title: content.column2, links: column2 },
  ].filter((c) => c.links.length > 0);

  return (
    <footer className="mt-20 border-t border-line lg:mt-32">
      <div className="mx-auto grid max-w-[1440px] gap-14 px-5 py-20 sm:px-8 md:grid-cols-[2fr_1fr_1fr] lg:px-12">
        <div data-reveal>
          {content.heading && <p className="font-serif text-3xl font-light leading-snug md:max-w-sm">{content.heading}</p>}
          {content.text && <p className="mt-6 max-w-sm whitespace-pre-line text-ink-soft">{content.text}</p>}
        </div>
        {columns.map((col, i) => (
          <div key={i} data-reveal data-reveal-delay={String(150 * (i + 1))}>
            {col.title && <p className="eyebrow mb-3">{col.title}</p>}
            <LinkList links={col.links} />
          </div>
        ))}
      </div>
      <div className="mx-auto flex max-w-[1440px] flex-wrap justify-between gap-4 border-t border-line px-5 py-6 text-xs text-ink-faint sm:px-8 lg:px-12">
        <p>© {new Date().getFullYear()} {site.name}.{content.note && ` ${content.note}`}</p>
        {content.small && <p>{content.small}</p>}
      </div>
    </footer>
  );
}

function LinkList({ links }: { links: Link[] }) {
  return (
    <ul>
      {links.map((l) => (
        <li key={l.id}>
          <MenuLink href={l.href} className="inline-flex min-h-11 items-center"><span className="link-quiet">{l.label}</span></MenuLink>
        </li>
      ))}
    </ul>
  );
}
