"use client";

import { useSubmitKeepingValues } from "@/lib/use-keep-values";
import { SubmitButton } from "@/components/admin/submit-button";
import { useActionState, useEffect, useState } from "react";
import { Field, FormError, Select, TextArea } from "@/components/admin/field";
import { toRupeesText } from "@/lib/admin/money";
import { SOURCE_LABEL, SOURCE_TYPES, type SourceType } from "@/lib/admin/sourcing-options";
import { formatPaise } from "@/lib/format";
import { prettyPhone } from "@/lib/phone";
import { deleteSource, saveSource } from "./sourcing-actions";

export interface SourceView {
  id: string;
  sourceType: SourceType;
  sourceName: string | null;
  sourceUrl: string | null;
  contactPhone: string | null;
  costPricePaise: number | null;
  notes: string | null;
}

const host = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
};

function Margin({ cost, price }: { cost: number | null; price: number | null }) {
  if (cost === null || price === null || cost === 0) return null;
  const margin = price - cost;
  const pct = Math.round((margin / cost) * 100); // on top of the cost, like the product's Margin field (D37)
  return (
    <span className={margin < 0 ? "text-red-700 dark:text-red-400" : "text-ink-soft"}>
      {" "}· margin {margin < 0 ? "−" : ""}{formatPaise(Math.abs(margin))} ({pct}%)
    </span>
  );
}

/**
 * 🔒 Private sourcing panel on the product page: where this product is bought, the contact,
 * the cost price and the margin. Visible only to owner, admin and catalog manager.
 */
export function SourcingPanel({
  productId,
  sources,
  sellingPricePaise,
}: {
  productId: string;
  sources: SourceView[];
  sellingPricePaise: number | null;
}) {
  const [editing, setEditing] = useState<string | "new" | null>(null);

  return (
    <section aria-labelledby="sourcing" className="border border-line p-5 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="sourcing" className="eyebrow">🔒 Sourcing · private</h2>
        <p className="text-xs text-ink-faint">Only owner, admin and catalogue managers see this. Never shown on the website.</p>
      </div>

      {sources.length === 0 && editing !== "new" && (
        <p className="mt-5 text-sm text-ink-soft">
          No source yet. Note where you buy this product (Amazon, a local shop, a wholesaler…) and what it costs you.
        </p>
      )}

      <ul className="mt-5 divide-y divide-line">
        {sources.map((s) =>
          editing === s.id ? (
            <li key={s.id} className="py-5">
              <SourceForm productId={productId} initial={s} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={s.id} className="flex flex-wrap items-start justify-between gap-4 py-5">
              <div className="min-w-0 flex-1 space-y-1 text-sm">
                <p>
                  <span className="eyebrow mr-2 text-[10px]">{SOURCE_LABEL[s.sourceType]}</span>
                  {s.sourceName && <span className="font-medium">{s.sourceName}</span>}
                </p>
                {s.sourceUrl && (
                  <p className="truncate">
                    <a href={s.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="link-quiet">
                      {host(s.sourceUrl)} ↗
                    </a>
                  </p>
                )}
                {s.contactPhone && (
                  <p>
                    {prettyPhone(s.contactPhone)} ·{" "}
                    <a href={`tel:${s.contactPhone}`} className="link-quiet">Call</a> ·{" "}
                    <a href={`https://wa.me/${s.contactPhone.replace(/^\+/, "")}`} target="_blank" rel="noopener noreferrer" className="link-quiet">
                      WhatsApp
                    </a>
                  </p>
                )}
                {s.costPricePaise !== null && (
                  <p>
                    Cost {formatPaise(s.costPricePaise)}
                    <Margin cost={s.costPricePaise} price={sellingPricePaise} />
                  </p>
                )}
                {s.notes && <p className="whitespace-pre-line text-ink-soft">{s.notes}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-4">
                <button type="button" className="eyebrow link-quiet min-h-9 cursor-pointer text-[10px]"
                  onClick={() => setEditing(s.id)} aria-label={`Edit source ${s.sourceName ?? SOURCE_LABEL[s.sourceType]}`}>
                  Edit
                </button>
                <form action={deleteSource}
                  onSubmit={(e) => { if (!confirm("Delete this source?")) e.preventDefault(); }}>
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="productId" value={productId} />
                  <SubmitButton className="eyebrow min-h-9 cursor-pointer text-[10px] text-red-700 dark:text-red-400" pendingText="Deleting…"
                    aria-label={`Delete source ${s.sourceName ?? SOURCE_LABEL[s.sourceType]}`}>
                    Delete
                  </SubmitButton>
                </form>
              </div>
            </li>
          ),
        )}
      </ul>

      {editing === "new" ? (
        <div className="border-t border-line pt-5">
          <SourceForm productId={productId} onDone={() => setEditing(null)} />
        </div>
      ) : (
        editing === null && (
          <button type="button" className="btn btn-ghost mt-4 min-h-10 px-4 text-[11px]" onClick={() => setEditing("new")}>
            Add a source
          </button>
        )
      )}
    </section>
  );
}

function SourceForm({ productId, initial, onDone }: { productId: string; initial?: SourceView; onDone: () => void }) {
  const [state, action, pending] = useActionState(saveSource, undefined);
  const submit = useSubmitKeepingValues(action);
  const fe = state?.fieldErrors;
  useEffect(() => { if (state?.ok) onDone(); }, [state, onDone]);

  return (
    <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2" noValidate>
      <FormError message={state?.error} />
      <input type="hidden" name="productId" value={productId} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <Select label="Bought from" name="sourceType" defaultValue={initial?.sourceType ?? "local_shop"}>
        {SOURCE_TYPES.map((t) => <option key={t} value={t}>{SOURCE_LABEL[t]}</option>)}
      </Select>
      <Field label="Shop / seller name" name="sourceName" defaultValue={initial?.sourceName ?? ""} error={fe?.sourceName} maxLength={120}
        hint="e.g. Sharma Lace House, Chandni Chowk" />
      <Field label="Link (optional)" name="sourceUrl" defaultValue={initial?.sourceUrl ?? ""} error={fe?.sourceUrl} inputMode="url"
        hint="Product page on Amazon, Flipkart, the seller’s site…" />
      <Field label="Contact phone (optional)" name="contactPhone" type="tel" defaultValue={initial?.contactPhone ?? ""} error={fe?.contactPhone}
        hint="e.g. 98123 45678" />
      <Field label="Cost price ₹ (optional)" name="costPrice" inputMode="decimal" defaultValue={toRupeesText(initial?.costPricePaise ?? null)} error={fe?.costPrice}
        hint="What it costs you. Used to show your margin." />
      <div className="sm:col-span-2">
        <TextArea label="Notes (optional)" name="notes" rows={3} defaultValue={initial?.notes ?? ""} error={fe?.notes}
          hint="Minimum order, delivery time, colours available…" />
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <button type="submit" className="btn btn-solid min-h-10 px-5 text-[11px]" disabled={pending}>
          {pending ? "Saving…" : "Save source"}
        </button>
        <button type="button" className="eyebrow link-quiet min-h-9 cursor-pointer text-[10px]" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
