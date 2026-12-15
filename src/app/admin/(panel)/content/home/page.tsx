import type { Metadata } from "next";
import Link from "next/link";
import { loadHomeSections } from "@/lib/admin/home";
import { requireStaff } from "@/lib/auth/staff";
import { ADDABLE_TYPES, MAX_SECTIONS, SECTION_HINT, SECTION_LABEL } from "@/lib/home/schema";
import { SectionList } from "./section-list";

export const metadata: Metadata = { title: "Home page" };

export default async function HomeSectionsPage() {
  await requireStaff("catalog.manage");
  const sections = await loadHomeSections();
  const full = sections.length >= MAX_SECTIONS;

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <Link href="/admin/content" className="eyebrow link-quiet inline-flex min-h-11 items-center">← Content</Link>
          <h1 className="mt-3 font-serif text-4xl font-light lg:text-5xl">Home page</h1>
          <p className="mt-3 max-w-xl text-sm text-ink-soft">
            The sections of the home page, top to bottom. Drag <span aria-hidden>⠿</span> (or use ↑ ↓) to change the order.
            Saved changes show on the website within about a minute (the site keeps a fast saved copy that refreshes after a visit or two).
          </p>
        </div>
        <a href="/" target="_blank" rel="noopener noreferrer" className="btn btn-ghost">View home page ↗</a>
      </div>

      <SectionList
        sections={sections.map((s) => ({
          id: s.id, type: s.type, label: SECTION_LABEL[s.type], title: s.title, isVisible: s.isVisible,
          detail: s.section?.type === "products"
            ? (s.section.content.source === "picked" ? `${s.itemCount} hand-picked` : "automatic")
            : s.section?.type === "categories" ? (s.section.content.mode === "picked" ? `${s.itemCount} picked` : "all main categories") : "",
        }))}
      />

      <section aria-labelledby="h-add" className="mt-12">
        <h2 id="h-add" className="eyebrow">Add a section</h2>
        {full ? (
          <p className="mt-4 text-sm text-ink-soft">The home page has the most sections allowed ({MAX_SECTIONS}). Delete one to add another.</p>
        ) : (
          <div className="mt-4 grid gap-px border border-line bg-line sm:grid-cols-2">
            {ADDABLE_TYPES.map((t) => (
              <Link key={t} href={`/admin/content/home/new?type=${t}`} className="group bg-paper p-5 transition-colors duration-500 hover:bg-paper-deep/60">
                <p className="text-[15px]">+ {SECTION_LABEL[t]}</p>
                <p className="mt-1 text-sm text-ink-soft">{SECTION_HINT[t]}</p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
