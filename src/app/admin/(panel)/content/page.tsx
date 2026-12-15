import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "Content" };

const PARTS = [
  { href: "/admin/content/home", title: "Home page", text: "The sections of the home page: the hero at the top, category tiles, product rows, spotlights and quotes." },
  { href: "/admin/content/header", title: "Header menu", text: "The links at the top of every page (and in the phone “Menu”): categories, collections or your own links." },
  { href: "/admin/content/footer", title: "Footer", text: "The bottom of every page: the big line, the short text, both link columns and the small print." },
];

/** Admin → Content (D39): one place for the website's words and menus. */
export default async function ContentPage() {
  await requireStaff("catalog.manage");
  return (
    <div className="max-w-5xl">
      <p className="eyebrow">Website</p>
      <h1 className="mt-3 font-serif text-4xl font-light lg:text-5xl">Content</h1>
      <p className="mt-3 max-w-xl text-sm text-ink-soft">
        Everything on the website that isn’t a product or a category. Pick what you want to change.
        Saved changes show on the website within about a minute.
      </p>
      <ul className="mt-10 grid gap-px border border-line bg-line sm:grid-cols-3">
        {PARTS.map((p) => (
          <li key={p.href} className="bg-paper">
            <Link href={p.href} className="block h-full p-6 transition-colors duration-500 hover:bg-paper-deep/60">
              <p className="font-serif text-2xl font-light">{p.title} <span aria-hidden>→</span></p>
              <p className="mt-2 text-sm text-ink-soft">{p.text}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
