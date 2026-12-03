"use client";

import { useActionState, useEffect, useRef } from "react";
import { useSubmitKeepingValues } from "@/lib/use-keep-values";
import { FormError } from "@/components/admin/field";
import { addInquiryNote } from "../actions";

/** Add a note (the box clears only after a successful save) to the inquiry's timeline. Notes are signed with your name and can't be edited. */
export function NoteForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(addInquiryNote, undefined);
  const submit = useSubmitKeepingValues(action);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) form.current?.reset(); }, [state]);
  const err = state?.fieldErrors?.body?.[0];

  return (
    <form ref={form} onSubmit={submit} className="mt-4 space-y-3" noValidate>
      <FormError message={state?.error} />
      <input type="hidden" name="id" value={id} />
      <label htmlFor="note-body" className="sr-only">Add a note</label>
      <textarea id="note-body" name="body" rows={3} maxLength={2000}
        placeholder="e.g. Called — wants it in blue, will confirm by Friday."
        aria-invalid={err ? true : undefined} aria-describedby={err ? "note-err" : undefined}
        className="w-full border border-line bg-transparent px-4 py-3 text-[15px] leading-relaxed outline-none transition-colors duration-500 focus:border-ink aria-[invalid]:border-red-700" />
      {err && <p id="note-err" className="text-xs text-red-700 dark:text-red-400">{err}</p>}
      <button type="submit" className="btn btn-ghost" disabled={pending}>{pending ? "Saving…" : "Add note"}</button>
    </form>
  );
}
