"use client";

import { useRef, useState, type ReactNode } from "react";
import { SubmitButton } from "@/components/admin/submit-button";
import { deleteInquiries } from "./actions";

/**
 * Owner/Admin only (D40): wraps the inquiries list so each row's checkbox (name="ids") can be
 * ticked, then "Delete selected" removes them all after one confirm. The server re-checks the
 * role and the database refuses deletes from anyone else.
 */
export function BulkDeleteForm({ back, count, children }: { back: string; count: number; children: ReactNode }) {
  const form = useRef<HTMLFormElement>(null);
  const [selected, setSelected] = useState(0);
  const boxes = () => Array.from(form.current?.querySelectorAll<HTMLInputElement>('input[name="ids"]') ?? []);
  const sync = () => setSelected(boxes().filter((b) => b.checked).length);
  const all = count > 0 && selected === count;

  return (
    <form
      ref={form}
      action={deleteInquiries}
      onChange={sync}
      onSubmit={(e) => {
        const n = boxes().filter((b) => b.checked).length;
        if (n === 0 || !confirm(`Delete ${n === 1 ? "this item" : `these ${n} items`}? Their notes and history go too. This can’t be undone.`)) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="back" value={back} />
      <div className="mt-6 flex min-h-11 flex-wrap items-center justify-between gap-3 pb-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink-soft">
          <input
            type="checkbox"
            checked={all}
            ref={(el) => { if (el) el.indeterminate = selected > 0 && !all; }}
            onChange={(e) => {
              e.stopPropagation();
              for (const b of boxes()) b.checked = e.target.checked;
              sync();
            }}
            className="size-4 accent-ink"
          />
          {selected > 0 ? `${selected} selected` : "Select all on this page"}
        </label>
        <SubmitButton disabled={selected === 0} pendingText="Deleting…"
          className="btn min-h-10 border border-red-700/50 px-5 text-[11px] text-red-700 enabled:hover:bg-red-700 enabled:hover:text-paper disabled:opacity-40 dark:text-red-400">
          {selected > 1 ? `Delete ${selected} selected` : "Delete selected"}
        </SubmitButton>
      </div>
      {children}
    </form>
  );
}

/** One row's tick box. Lives in the server-rendered list, inside BulkDeleteForm. */
export function RowCheckbox({ id, label }: { id: string; label: string }) {
  return (
    <label className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-start justify-center pt-5 sm:pt-6">
      <span className="sr-only">Select {label}</span>
      <input type="checkbox" name="ids" value={id} className="size-4 accent-ink" />
    </label>
  );
}
