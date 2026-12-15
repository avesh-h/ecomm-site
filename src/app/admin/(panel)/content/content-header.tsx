import Link from "next/link";
import type { ReactNode } from "react";

/** Title block for the Content pages, with "← Content" to go back to the hub. */
export function ContentHeader({ title, children, view }: { title: string; children?: ReactNode; view?: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6">
      <div>
        <Link href="/admin/content" className="eyebrow link-quiet inline-flex min-h-11 items-center">← Content</Link>
        <h1 className="mt-2 font-serif text-4xl font-light lg:text-5xl">{title}</h1>
        {children && <div className="mt-3 max-w-xl text-sm text-ink-soft">{children}</div>}
      </div>
      {view && <a href={view} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">View website ↗</a>}
    </div>
  );
}
