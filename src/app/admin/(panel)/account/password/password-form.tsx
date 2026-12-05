"use client";

import { useSubmitKeepingValues } from "@/lib/use-keep-values";
import { useActionState } from "react";
import { FormError } from "@/components/admin/field";
import { PasswordField } from "@/components/admin/password-field";
import { changePassword } from "./actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, undefined);
  const submit = useSubmitKeepingValues(action);
  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <FormError message={state?.error} />
      <PasswordField label="New password" name="password" autoComplete="new-password" required
        hint="At least 8 characters." error={state?.fieldErrors?.password} />
      <PasswordField label="Confirm new password" name="confirm" autoComplete="new-password" required error={state?.fieldErrors?.confirm} />
      <button type="submit" className="btn btn-solid w-full" disabled={pending}>{pending ? "Saving…" : "Save password"}</button>
    </form>
  );
}
