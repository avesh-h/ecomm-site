"use client";

import { useActionState } from "react";
import { Field, FormError } from "@/components/admin/field";
import { changePassword } from "./actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, undefined);
  return (
    <form action={action} className="space-y-6" noValidate>
      <FormError message={state?.error} />
      <Field label="New password" name="password" type="password" autoComplete="new-password" required
        hint="At least 12 characters, with upper- and lower-case letters and a number." error={state?.fieldErrors?.password} />
      <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" required error={state?.fieldErrors?.confirm} />
      <button type="submit" className="btn btn-solid w-full" disabled={pending}>{pending ? "Saving…" : "Save password"}</button>
    </form>
  );
}
