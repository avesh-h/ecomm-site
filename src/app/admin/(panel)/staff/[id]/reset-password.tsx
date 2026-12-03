"use client";

import { useActionState } from "react";
import { FormError } from "@/components/admin/field";
import { resetStaffPassword, type StaffFormState } from "../actions";
import { PasswordNotice } from "../password-notice";

export function ResetPassword({ id, name }: { id: string; name: string }) {
  const [state, action, pending] = useActionState<StaffFormState, FormData>(resetStaffPassword, undefined);
  if (state?.ok && state.password) return <PasswordNotice password={state.password} />;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <FormError message={state?.error} />
      <p className="text-sm text-ink-soft">Forgot their password? Make a new temporary one for {name}. Their old password stops working.</p>
      <button type="submit" className="btn btn-ghost" disabled={pending}>{pending ? "Resetting…" : "Reset password"}</button>
    </form>
  );
}
