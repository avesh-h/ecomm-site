"use client";

import { useActionState } from "react";
import { Field, FormError, TextArea } from "@/components/admin/field";
import type { FooterContent } from "@/lib/site-content/schema";
import { useSubmitKeepingValues } from "@/lib/use-keep-values";
import { saveFooter } from "../actions";

export function FooterForm({ footer }: { footer: FooterContent }) {
  const [state, action, pending] = useActionState(saveFooter, undefined);
  const submit = useSubmitKeepingValues(action);
  const err = state?.fieldErrors;
  return (
    <form onSubmit={submit} className="mt-10 space-y-7 border border-line p-6 sm:p-8" noValidate aria-label="Footer words">
      <h2 className="eyebrow">Words</h2>
      <FormError message={state?.error} />
      {state?.ok && <p role="status" className="border border-line px-4 py-3 text-sm">Saved. The website shows it within about a minute.</p>}
      <Field label="Big line" name="heading" maxLength={120} defaultValue={footer.heading} error={err?.heading}
        hint="The large serif sentence on the left." />
      <TextArea label="Short text" name="text" rows={3} maxLength={300} defaultValue={footer.text} error={err?.text}
        hint="Under the big line, e.g. how to reach you." />
      <div className="grid gap-7 sm:grid-cols-2">
        <Field label="Column 1 heading" name="column1" maxLength={40} defaultValue={footer.column1} error={err?.column1} hint="e.g. Shop" />
        <Field label="Column 2 heading" name="column2" maxLength={40} defaultValue={footer.column2} error={err?.column2} hint="e.g. Collections" />
      </div>
      <div className="grid gap-7 sm:grid-cols-2">
        <Field label="Small print" name="note" maxLength={160} defaultValue={footer.note} error={err?.note}
          hint="Shown after “© year Saar.” at the very bottom." />
        <Field label="Bottom right" name="small" maxLength={60} defaultValue={footer.small} error={err?.small} hint="e.g. Made in India" />
      </div>
      <button type="submit" className="btn btn-solid" disabled={pending}>{pending ? "Saving…" : "Save footer"}</button>
    </form>
  );
}
