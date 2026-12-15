"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { SubmitButton } from "@/components/admin/submit-button";
import { showToast } from "@/components/toaster";
import { deleteHomeSection, reorderHomeSections, setHomeSectionVisible } from "./actions";

const noop = () => () => {};

interface Row { id: string; type: string; label: string; title: string; detail: string; isVisible: boolean }

/**
 * The home page sections in order. Drag the ⠿ handle (computer) or use ↑ ↓ (phones, keyboard).
 * The hero is pinned at the top. Each move is saved straight away.
 */
export function SectionList({ sections }: { sections: Row[] }) {
  const [rows, setRows] = useState(sections);
  const [synced, setSynced] = useState(sections);
  const [dragId, setDragId] = useState<string | null>(null); // for the faded look
  const dragging = useRef<string | null>(null); // read straight away by the drop targets
  const [pending, startTransition] = useTransition();
  // Until the page's code has loaded, moving can't work: keep the controls disabled (no dead clicks).
  const ready = useSyncExternalStore(noop, () => true, () => false);
  const busy = pending || !ready;

  // New data from the server (after hide/delete/save) replaces the local order.
  if (synced !== sections) {
    setSynced(sections);
    setRows(sections);
  }

  function save(next: Row[]) {
    const before = rows;
    setRows(next);
    startTransition(async () => {
      try {
        const r = await reorderHomeSections(next.map((x) => x.id));
        if ("error" in r) { setRows(before); showToast(r.error, "error"); }
        else showToast("Order saved.");
      } catch {
        setRows(before);
        showToast("Couldn't save the new order. Check your connection and try again.", "error");
      }
    });
  }

  function move(from: number, to: number) {
    if (to < 1 || to >= rows.length || from === to || rows[from].type === "hero") return; // hero stays first
    const next = [...rows];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    save(next);
  }

  return (
    <ol className="mt-10 divide-y divide-line border-y border-line" aria-busy={pending || undefined}>
      {rows.map((r, i) => {
        const hero = r.type === "hero";
        return (
          <li
            key={r.id}
            data-section={r.type}
            className={`flex flex-wrap items-center gap-x-4 gap-y-3 py-4 transition-colors duration-300 sm:flex-nowrap sm:px-2 ${dragId === r.id ? "opacity-40" : ""}`}
            onDragOver={(e) => { if (dragging.current && !hero) e.preventDefault(); }}
            onDrop={(e) => {
              e.preventDefault();
              const from = rows.findIndex((x) => x.id === dragging.current);
              dragging.current = null;
              setDragId(null);
              if (from >= 0) move(from, Math.max(1, i));
            }}
          >
            <span
              draggable={!hero && !busy}
              onDragStart={(e) => {
                dragging.current = r.id;
                setDragId(r.id);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", r.title); // some browsers only start a drag with data
              }}
              onDragEnd={() => { dragging.current = null; setDragId(null); }}
              aria-hidden
              title={hero ? "The hero always stays first" : "Drag to move"}
              className={`hidden w-5 shrink-0 select-none text-center text-lg sm:block ${hero ? "text-ink-faint/40" : "cursor-grab text-ink-faint active:cursor-grabbing"}`}
            >
              {hero ? "·" : "⠿"}
            </span>

            <div className={`min-w-0 basis-full sm:basis-auto sm:flex-1 ${r.isVisible ? "" : "opacity-50"}`}>
              <p className="eyebrow text-[10px]">
                {r.label}{r.detail ? ` · ${r.detail}` : ""}{hero ? " · always first" : ""}
                {!r.isVisible && <span className="ml-2 border border-line px-1.5 py-0.5 text-ink">Hidden</span>}
              </p>
              <p className="mt-1 truncate font-serif text-lg">{r.title}</p>
            </div>

            <div className="-ml-3 flex shrink-0 items-center gap-1 sm:ml-0">
              {!hero && (
                <>
                  <button type="button" aria-label={`Move “${r.title}” up`} disabled={busy || i <= 1}
                    onClick={() => move(i, i - 1)} className="inline-flex size-11 items-center justify-center text-ink-soft hover:text-ink disabled:opacity-25">↑</button>
                  <button type="button" aria-label={`Move “${r.title}” down`} disabled={busy || i >= rows.length - 1}
                    onClick={() => move(i, i + 1)} className="inline-flex size-11 items-center justify-center text-ink-soft hover:text-ink disabled:opacity-25">↓</button>
                </>
              )}
              <form action={setHomeSectionVisible}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="visible" value={r.isVisible ? "0" : "1"} />
                <SubmitButton aria-label={`${r.isVisible ? "Hide" : "Show"} “${r.title}”`} pendingText="…"
                  className="eyebrow min-h-11 min-w-14 px-2 text-[10px] text-ink-soft hover:text-ink">
                  {r.isVisible ? "Hide" : "Show"}
                </SubmitButton>
              </form>
              <Link href={`/admin/content/home/${r.id}`} className="btn btn-ghost min-h-10 px-4 text-[11px]">Edit</Link>
              {!hero && (
                <form action={deleteHomeSection}
                  onSubmit={(e) => { if (!window.confirm(`Delete the section “${r.title}”? This can’t be undone.`)) e.preventDefault(); }}>
                  <input type="hidden" name="id" value={r.id} />
                  <SubmitButton aria-label={`Delete “${r.title}”`} pendingText="…"
                    className="eyebrow min-h-11 px-2 text-[10px] text-ink-faint hover:text-red-700">Delete</SubmitButton>
                </form>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
