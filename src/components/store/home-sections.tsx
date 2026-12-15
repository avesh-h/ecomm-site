import Link from "next/link";
import type { ReactNode } from "react";
import { ProductGrid } from "@/components/store/product-card";
import { ProductPlate } from "@/components/store/product-plate";
import type { HomeBlock, HomePhoto } from "@/lib/home";

/*
 * The home page sections (D35). Same look as the original hand-written home page; the words,
 * photos, products and order now come from Admin → Content → Home page.
 */

const external = (href: string) => href.startsWith("https://");

function Button({ label, href, solid, delay }: { label: string; href: string; solid?: boolean; delay?: string }) {
  if (!label || !href) return null;
  const cls = `btn ${solid ? "btn-solid" : "btn-ghost"}`;
  return external(href)
    ? <a href={href} className={cls} rel="noopener noreferrer" data-reveal={delay ? "" : undefined} data-reveal-delay={delay}>{label}</a>
    : <Link href={href} className={cls} data-reveal={delay ? "" : undefined} data-reveal-delay={delay}>{label}</Link>;
}

function Photo({ photo, sizes, priority }: { photo: HomePhoto | null; sizes: string; priority?: boolean }) {
  const plate = <ProductPlate image={photo ? { ...photo.image, alt: photo.alt } : null} priority={priority} sizes={sizes} />;
  return photo?.href ? <Link href={photo.href} aria-label={photo.alt || undefined} className="block">{plate}</Link> : plate;
}

function Hero({ block }: { block: Extract<HomeBlock, { type: "hero" }> }) {
  const c = block.content;
  return (
    <section className="mx-auto grid max-w-[1440px] gap-12 px-5 pb-24 pt-16 sm:px-8 lg:grid-cols-12 lg:px-12 lg:pb-36 lg:pt-28">
      <div className="lg:col-span-6 lg:self-end">
        {c.eyebrow && <p className="eyebrow" data-reveal>{c.eyebrow}</p>}
        {/* No scroll-reveal on the headline or first image: they are the LCP elements and must paint immediately. */}
        <h1 className="mt-6 font-serif text-[44px] font-light leading-[1.05] sm:text-6xl lg:text-[84px]">
          {c.line1}
          {c.line2 && (
            <>
              <br />
              <em className="font-light [font-family:var(--font-display-italic),var(--font-display)]">{c.line2}</em>
            </>
          )}
        </h1>
        {c.text && <p className="mt-8 max-w-md text-ink-soft" data-reveal data-reveal-delay="300">{c.text}</p>}
        {(c.primary.label && c.primary.href) || (c.secondary.label && c.secondary.href) ? (
          <div className="mt-10 flex flex-wrap gap-4" data-reveal data-reveal-delay="450">
            <Button {...c.primary} solid />
            <Button {...c.secondary} />
          </div>
        ) : null}
      </div>
      <div className="grid grid-cols-5 gap-4 lg:col-span-6 lg:gap-6">
        <div className="col-span-3">
          <Photo photo={block.photos[0]} priority sizes="(min-width: 1024px) 30vw, 60vw" />
        </div>
        <div className="col-span-2 mt-24" data-reveal data-reveal-delay="400">
          <Photo photo={block.photos[1]} sizes="(min-width: 1024px) 20vw, 40vw" />
        </div>
      </div>
    </section>
  );
}

function Categories({ block, space }: { block: Extract<HomeBlock, { type: "categories" }>; space: string }) {
  const hid = `h-${block.id}`;
  return (
    <section className={`mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 ${space}`} aria-labelledby={block.content.heading ? hid : undefined} aria-label={block.content.heading ? undefined : "Categories"}>
      {block.content.heading && <h2 id={hid} className="eyebrow mb-6 md:mb-10" data-reveal>{block.content.heading}</h2>}
      {/* Phones: 2-column grid. */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6 md:gap-y-14">
        {block.categories.map(({ category: c, cover }, i) => (
          <Link key={c.id} href={`/c/${c.path}`} className="group block" data-reveal data-reveal-delay={String((i % 3) * 150)}>
            <ProductPlate image={cover} sizes="(min-width: 768px) 33vw, 50vw" />
            <div className="mt-4 flex items-baseline justify-between gap-3 md:mt-6">
              <h3 className="font-serif text-xl font-light leading-tight md:text-3xl"><span className="link-quiet">{c.name}</span></h3>
              <span className="eyebrow hidden md:inline">Discover</span>
            </div>
            {c.description && <p className="mt-2 hidden max-w-sm text-sm text-ink-soft md:block">{c.description}</p>}
          </Link>
        ))}
      </div>
    </section>
  );
}

function Products({ block, space }: { block: Extract<HomeBlock, { type: "products" }>; space: string }) {
  const hid = `h-${block.id}`;
  return (
    <section className={`mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 ${space}`} aria-labelledby={hid}>
      <div className="mb-12 flex items-end justify-between gap-6">
        <h2 id={hid} className="font-serif text-4xl font-light lg:text-5xl" data-reveal>{block.content.heading}</h2>
        {block.content.text && (
          <p className="hidden max-w-xs text-sm text-ink-soft md:block" data-reveal data-reveal-delay="150">{block.content.text}</p>
        )}
      </div>
      <ProductGrid products={block.products} />
    </section>
  );
}

function Spotlight({ block, space }: { block: Extract<HomeBlock, { type: "spotlight" }>; space: string }) {
  const c = block.content;
  const shown = block.photos.filter((p): p is HomePhoto => !!p);
  return (
    <section className={`bg-paper-deep py-16 transition-colors duration-[900ms] lg:py-36 ${space}`}>
      <div className={`mx-auto grid max-w-[1440px] items-center gap-12 px-5 sm:px-8 lg:px-12 ${shown.length ? "lg:grid-cols-2" : ""}`}>
        {shown.length > 0 && (
          <div className="grid grid-cols-2 gap-4 lg:gap-6">
            {shown.map((p, i) => (
              <div key={p.image.id} className={i === 1 ? "mt-16" : ""} data-reveal data-reveal-delay={String(i * 200)}>
                <Photo photo={p} sizes="(min-width: 1024px) 25vw, 50vw" />
              </div>
            ))}
          </div>
        )}
        <div className={shown.length ? "lg:pl-12" : "max-w-2xl"}>
          {c.eyebrow && <p className="eyebrow" data-reveal>{c.eyebrow}</p>}
          <h2 className="mt-5 font-serif text-5xl font-light leading-tight lg:text-6xl" data-reveal data-reveal-delay="150">{c.heading}</h2>
          {c.text && <p className="mt-6 max-w-md whitespace-pre-line text-ink-soft" data-reveal data-reveal-delay="300">{c.text}</p>}
          {c.button.label && c.button.href && (
            <div className="mt-10"><Button {...c.button} delay="450" /></div>
          )}
        </div>
      </div>
    </section>
  );
}

function Quote({ block, space }: { block: Extract<HomeBlock, { type: "quote" }>; space: string }) {
  return (
    <section className={`mx-auto max-w-3xl px-5 text-center ${space}`}>
      <p className="font-serif text-3xl font-light leading-snug lg:text-[40px]" data-reveal>“{block.content.quote}”</p>
      {block.content.caption && <p className="eyebrow mt-8" data-reveal data-reveal-delay="200">{block.content.caption}</p>}
    </section>
  );
}

/** Renders all blocks in order with the original spacing rhythm. */
export function HomeSections({ blocks, fallbackTitle }: { blocks: HomeBlock[]; fallbackTitle: string }) {
  const out: ReactNode[] = [];
  // The page always needs one main heading (the hero's). If the hero is hidden, keep one for screen readers and Google.
  if (!blocks.some((b) => b.type === "hero")) out.push(<h1 key="h1" className="sr-only">{fallbackTitle}</h1>);
  blocks.forEach((b, i) => {
    const prev = blocks[i - 1];
    // Right after the hero: no gap (the hero has its own bottom padding). First on the page: top padding.
    const space = prev?.type === "hero" ? "" : i === 0 ? "pt-16 lg:pt-28" : "mt-20 lg:mt-44";
    switch (b.type) {
      case "hero": out.push(<Hero key={b.id} block={b} />); break;
      case "categories": out.push(<Categories key={b.id} block={b} space={space} />); break;
      case "products": out.push(<Products key={b.id} block={b} space={space} />); break;
      case "spotlight": out.push(<Spotlight key={b.id} block={b} space={space} />); break;
      case "quote": out.push(<Quote key={b.id} block={b} space={space} />); break;
    }
  });
  return <>{out}</>;
}
