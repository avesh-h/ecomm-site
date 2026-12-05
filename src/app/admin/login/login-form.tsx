"use client";

import { useSubmitKeepingValues } from "@/lib/use-keep-values";
import { useActionState } from "react";
import { Field, FormError } from "@/components/admin/field";
import { PasswordField } from "@/components/admin/password-field";
import { signIn } from "../actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, undefined);
  const submit = useSubmitKeepingValues(action);
  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <FormError message={state?.error} />
      <Field label="Email" name="email" type="email" autoComplete="username" required error={state?.fieldErrors?.email} />
      <PasswordField label="Password" name="password" autoComplete="current-password" required error={state?.fieldErrors?.password} />
      <button type="submit" className="btn btn-solid w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
