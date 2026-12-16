"use client";

import { SubmitButton } from "@/components/admin/submit-button";
import { deleteInquiries } from "../actions";

/** Owner/Admin only (D40): delete this one order/inquiry, with its notes and history. */
export function DeleteInquiryForm({ id, what }: { id: string; what: string }) {
  return (
    <form
      action={deleteInquiries}
      onSubmit={(e) => { if (!confirm(`Delete this ${what}? Its notes and history go too. This can’t be undone.`)) e.preventDefault(); }}
      className="border-t border-line pt-6"
    >
      <input type="hidden" name="ids" value={id} />
      <input type="hidden" name="back" value="/admin/inquiries" />
      <p className="text-sm text-ink-soft">Test or spam?</p>
      <SubmitButton pendingText="Deleting…"
        className="btn mt-3 min-h-10 w-full border border-red-700/50 px-5 text-[11px] text-red-700 hover:bg-red-700 hover:text-paper dark:text-red-400">
        Delete {what}
      </SubmitButton>
      <p className="mt-2 text-xs text-ink-faint">Removed for good, with its notes and history.</p>
    </form>
  );
}
