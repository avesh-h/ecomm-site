"use client";

import { useSubmitKeepingValues } from "@/lib/use-keep-values";
import Link from "next/link";
import { useActionState } from "react";
import { Field, FormError } from "@/components/admin/field";
import { ASSIGNABLE_ROLES, ROLE_SUMMARY, type AssignableRole } from "@/lib/admin/staff-options";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { addStaff, updateStaff, type StaffFormState } from "./actions";
import { PasswordNotice } from "./password-notice";

interface Values { id?: string; fullName: string; email: string; phone: string; role: AssignableRole }

/** Add a staff member (new) or change their name / phone / role (edit). */
export function StaffForm({ values }: { values?: Values }) {
  const editing = Boolean(values?.id);
  const [state, action, pending] = useActionState<StaffFormState, FormData>(editing ? updateStaff : addStaff, undefined);
  const submit = useSubmitKeepingValues(action);
  const fe = state?.fieldErrors;

  if (!editing && state?.ok && state.password) {
    return (
      <div className="max-w-lg space-y-6">
        <p role="status" className="font-serif text-2xl font-light">{state.message}</p>
        <PasswordNotice password={state.password} />
        <div className="flex flex-wrap gap-3">
          <Link href="/admin/staff" className="btn btn-solid">Back to staff</Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="max-w-lg space-y-7" noValidate>
      {values?.id && <input type="hidden" name="id" value={values.id} />}
      <FormError message={state?.error} />
      {editing && state?.ok && <p role="status" className="border border-line px-4 py-3 text-sm">{state.message}</p>}

      <Field label="Full name" name="fullName" autoComplete="off" required maxLength={120}
        defaultValue={values?.fullName} error={fe?.fullName} />
      {editing ? (
        <div>
          <p className="eyebrow mb-2">Email (used to sign in)</p>
          <p className="text-[15px]">{values?.email}</p>
        </div>
      ) : (
        <Field label="Email (used to sign in)" name="email" type="email" autoComplete="off" required
          hint="They sign in with this email. No email is sent to them." error={fe?.email} />
      )}
      <Field label="Mobile (optional)" name="phone" type="tel" inputMode="tel" autoComplete="off"
        defaultValue={values?.phone} error={fe?.phone} />

      <fieldset>
        <legend className="eyebrow mb-3">Role</legend>
        <div className="grid gap-2">
          {ASSIGNABLE_ROLES.map((r) => (
            <label key={r} className="flex cursor-pointer gap-3 border border-line p-4 transition-colors duration-500 has-[:checked]:border-ink">
              <input type="radio" name="role" value={r} defaultChecked={(values?.role ?? "sales_agent") === r} className="mt-1 accent-[var(--color-ink)]" />
              <span>
                <span className="block text-[15px]">{ROLE_LABELS[r]}</span>
                <span className="block text-sm text-ink-soft">{ROLE_SUMMARY[r]}</span>
              </span>
            </label>
          ))}
        </div>
        {fe?.role && <p className="mt-2 text-xs text-red-700 dark:text-red-400">{fe.role[0]}</p>}
      </fieldset>

      {!editing && (
        <Field label="Temporary password (optional)" name="password" type="text" autoComplete="off" spellCheck={false}
          hint="Leave empty and we’ll make a strong one. They must choose their own on first sign-in." error={fe?.password} />
      )}

      <button type="submit" className="btn btn-solid" disabled={pending}>
        {pending ? "Saving…" : editing ? "Save changes" : "Add staff member"}
      </button>
    </form>
  );
}
