"use client";

import { useSubmitKeepingValues } from "@/lib/use-keep-values";
import { useActionState } from "react";
import { Field, FormError } from "@/components/admin/field";
import { saveSettings } from "./actions";

export function SettingsForm({ whatsappDefault }: { whatsappDefault: string }) {
  const [state, action, pending] = useActionState(saveSettings, undefined);
  const submit = useSubmitKeepingValues(action);
  return (
    <form onSubmit={submit} className="max-w-lg space-y-7" noValidate>
      <FormError message={state?.error} />
      {state?.ok && <p role="status" className="border border-line px-4 py-3 text-sm">Saved.</p>}
      <fieldset className="space-y-4">
        <legend className="eyebrow mb-2">WhatsApp for inquiries</legend>
        <Field
          label="Default WhatsApp number" name="whatsappDefault" type="tel" inputMode="tel" required
          defaultValue={whatsappDefault} error={state?.fieldErrors?.whatsappDefault}
          hint="Receives every product inquiry unless the product or its category has its own number. Also used for the WhatsApp icon in the website header."
        />
      </fieldset>
      <button type="submit" className="btn btn-solid" disabled={pending}>{pending ? "Saving…" : "Save settings"}</button>
    </form>
  );
}
