"use client";

import { useActionState } from "react";
import { FormError } from "@/components/admin/field";
import { deleteCategory } from "../actions";

export function DeleteCategoryForm({ id, name }: { id: string; name: string }) {
  const [state, action, pending] = useActionState(deleteCategory, undefined);
  return (
    <form
      action={action}
      onSubmit={(e) => { if (!confirm(`Delete “${name}”? This can't be undone.`)) e.preventDefault(); }}
      className="space-y-4"
    >
      <input type="hidden" name="id" value={id} />
      <FormError message={state?.error} />
      <button type="submit" disabled={pending} className="btn min-h-10 border border-red-700/50 px-5 text-[11px] text-red-700 hover:bg-red-700 hover:text-paper dark:text-red-400">
        {pending ? "Deleting…" : "Delete category"}
      </button>
    </form>
  );
}
