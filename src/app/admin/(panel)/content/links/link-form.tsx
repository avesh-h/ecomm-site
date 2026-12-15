"use client";

import { useActionState, useState } from "react";
import { Field, FormError, Select } from "@/components/admin/field";
import { MENU_KIND_LABEL, MENU_KINDS, type Menu, type MenuKind } from "@/lib/site-content/schema";
import { useSubmitKeepingValues } from "@/lib/use-keep-values";
import { saveMenuItem } from "../actions";

export interface LinkTargets {
  categories: { id: string; name: string; path: string; depth: number; hidden: boolean }[];
  edits: { id: string; name: string; hidden: boolean }[];
}

export interface LinkValues { id?: string; kind: MenuKind; categoryId: string; editId: string; label: string; href: string }

const KIND_HINT: Record<MenuKind, string> = {
  category: "A category page. Its name follows the category unless you type your own words.",
  edit: "A collection page (Admin → collections).",
  link: "Any page on this site (e.g. /search) or another website (https://…, opens in a new tab).",
};

export function LinkForm({ menu, values, targets, cancelHref }: { menu: Menu; values: LinkValues; targets: LinkTargets; cancelHref: string }) {
  const [state, action, pending] = useActionState(saveMenuItem, undefined);
  const submit = useSubmitKeepingValues(action);
  const [kind, setKind] = useState<MenuKind>(values.kind);
  const err = state?.fieldErrors;

  return (
    <form onSubmit={submit} className="mt-10 max-w-xl space-y-7" noValidate>
      <FormError message={state?.error} />
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <input type="hidden" name="menu" value={menu} />

      <fieldset>
        <legend className="eyebrow mb-3">Link to</legend>
        <div className="grid gap-px border border-line bg-line sm:grid-cols-3">
          {MENU_KINDS.map((k) => (
            <label key={k} className={`flex min-h-12 cursor-pointer items-center gap-3 px-4 text-sm transition-colors duration-500 ${kind === k ? "bg-paper-deep" : "bg-paper hover:bg-paper-deep/50"}`}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="accent-current" />
              {MENU_KIND_LABEL[k]}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-faint">{KIND_HINT[kind]}</p>
      </fieldset>

      {kind === "category" && (
        <Select label="Category" name="categoryId" defaultValue={values.categoryId} error={err?.categoryId}>
          <option value="">Choose a category…</option>
          {targets.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {"  ".repeat(c.depth)}{c.name}{c.hidden ? " (hidden)" : ""}
            </option>
          ))}
        </Select>
      )}
      {kind === "edit" && (
        <Select label="Collection" name="editId" defaultValue={values.editId} error={err?.editId}>
          <option value="">Choose a collection…</option>
          {targets.edits.map((e) => (
            <option key={e.id} value={e.id}>{e.name}{e.hidden ? " (hidden)" : ""}</option>
          ))}
        </Select>
      )}
      {kind === "link" && (
        <Field label="Address" name="href" defaultValue={values.href} error={err?.href} maxLength={500}
          placeholder="/search or https://instagram.com/…" inputMode="url" autoComplete="off" />
      )}

      <Field
        label={kind === "link" ? "Words to show" : "Words to show (optional)"}
        name="label" defaultValue={values.label} error={err?.label} maxLength={40}
        hint={kind === "link" ? "Keep it short, e.g. Instagram" : "Leave empty to use the name, e.g. type “Women” instead of “Women’s Fashion”."}
      />

      <div className="flex flex-wrap items-center gap-6">
        <button type="submit" className="btn btn-solid" disabled={pending}>{pending ? "Saving…" : values.id ? "Save link" : "Add link"}</button>
        <a href={cancelHref} className="eyebrow link-quiet">Cancel</a>
      </div>
    </form>
  );
}
