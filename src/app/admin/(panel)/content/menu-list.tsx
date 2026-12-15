import Link from "next/link";
import { SubmitButton } from "@/components/admin/submit-button";
import type { AdminMenuItem } from "@/lib/admin/content";
import { MENU_KIND_LABEL, MENU_MAX, type Menu } from "@/lib/site-content/schema";
import { deleteMenuItem, moveMenuItem, toggleMenuItem } from "./actions";

const small = "eyebrow link-quiet cursor-pointer text-[10px]";

/** One menu's links with ↑ ↓, Hide/Show, Edit and Delete (plain forms, work without JavaScript). */
export function MenuList({ menu, items, title, empty }: { menu: Menu; items: AdminMenuItem[]; title: string; empty: string }) {
  const full = items.length >= MENU_MAX[menu];
  return (
    <section aria-label={title} className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="eyebrow">{title}</h2>
        {full ? (
          <p className="text-xs text-ink-faint">Most links allowed ({MENU_MAX[menu]}). Delete one to add another.</p>
        ) : (
          <Link href={`/admin/content/links/new?menu=${menu}`} className="btn btn-ghost min-h-11">+ Add link</Link>
        )}
      </div>
      {items.length === 0 ? (
        <p className="mt-4 border border-line p-6 text-sm text-ink-soft">{empty}</p>
      ) : (
        <ol className="mt-4 divide-y divide-line border-y border-line">
          {items.map((item, i) => (
            <li key={item.id} data-link={item.shownLabel} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 sm:flex-nowrap">
              <div className="min-w-0 flex-1">
                <p className={`font-serif text-lg ${item.isVisible ? "" : "text-ink-faint"}`}>{item.shownLabel}</p>
                <p className="truncate text-xs text-ink-faint">
                  {MENU_KIND_LABEL[item.kind]} · {item.shownHref}
                  {!item.isVisible && " · hidden"}
                </p>
                {item.isVisible && item.problem && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{item.problem}</p>}
              </div>
              <div className="flex w-full shrink-0 items-center justify-end gap-3 sm:w-auto">
                {(["up", "down"] as const).map((dir) => (
                  <form key={dir} action={moveMenuItem}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="menu" value={menu} />
                    <input type="hidden" name="direction" value={dir} />
                    <SubmitButton
                      disabled={dir === "up" ? i === 0 : i === items.length - 1}
                      aria-label={`Move ${item.shownLabel} ${dir}`}
                      className="grid size-9 place-items-center text-ink-soft transition-colors hover:text-ink disabled:opacity-25"
                    >
                      {dir === "up" ? "↑" : "↓"}
                    </SubmitButton>
                  </form>
                ))}
                <form action={toggleMenuItem}>
                  <input type="hidden" name="id" value={item.id} />
                  <input type="hidden" name="menu" value={menu} />
                  <input type="hidden" name="visible" value={String(!item.isVisible)} />
                  <SubmitButton className={`${small} w-10`} pendingText="…" aria-label={`${item.isVisible ? "Hide" : "Show"} ${item.shownLabel}`}>
                    {item.isVisible ? "Hide" : "Show"}
                  </SubmitButton>
                </form>
                <Link href={`/admin/content/links/${item.id}`} className={small} aria-label={`Edit ${item.shownLabel}`}>Edit</Link>
                <form action={deleteMenuItem}>
                  <input type="hidden" name="id" value={item.id} />
                  <input type="hidden" name="menu" value={menu} />
                  <SubmitButton className={`${small} text-red-700 dark:text-red-400`} pendingText="…" aria-label={`Delete ${item.shownLabel}`}>
                    Delete
                  </SubmitButton>
                </form>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
