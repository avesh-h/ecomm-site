"use client";

import { useActionState } from "react";
import { Field, FormError } from "@/components/admin/field";
import { signIn } from "../actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, undefined);
  return (
    <form action={action} className="space-y-6" noValidate>
      <FormError message={state?.error} />
      <Field label="Email" name="email" type="email" autoComplete="username" required error={state?.fieldErrors?.email} />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required error={state?.fieldErrors?.password} />
      <button type="submit" className="btn btn-solid w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
