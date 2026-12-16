import type { Metadata } from "next";
import Link from "next/link";
import { PAGE_SIZE, countByIntent, countInquiriesByStatus, loadAdminInquiries } from "@/lib/admin/inquiries";
import {
  INQUIRY_CHANNELS, INQUIRY_CHANNEL_LABEL, INQUIRY_INTENTS, INQUIRY_STATUSES, INQUIRY_STATUS_LABEL, STATUSES_FOR, statusFits,
} from "@/lib/admin/inquiry-options";
import { formatIst } from "@/lib/admin/time";
import { can } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/staff";
import { prettyPhone } from "@/lib/phone";
import { BulkDeleteForm, RowCheckbox } from "./bulk-delete-form";
import { IntentBadge, StatusBadge } from "./status-badge";

export const metadata: Metadata = { title: "Inquiries" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const field = "h-11 border border-line bg-transparent px-3 text-sm outline-none focus:border-ink";

export default async function InquiriesPage({ searchParams }: PageProps<"/admin/inquiries">) {
  const staff = await requireStaff("inquiries.manage");
  const canDelete = can(staff.role, "inquiries.delete");
  const sp = await searchParams;
  const q = one(sp.q)?.trim().slice(0, 80) || undefined;
  // Orders and inquiries share this page (D34). ?type=order|inquiry narrows it; the status
  // chips then show only that type's steps.
  const intent = INQUIRY_INTENTS.find((i) => i === one(sp.type));
  const rawStatus = INQUIRY_STATUSES.find((s) => s === one(sp.status));
  const status = rawStatus && (!intent || statusFits(intent, rawStatus)) ? rawStatus : undefined;
  const channel = INQUIRY_CHANNELS.find((c) => c === one(sp.channel));
  const from = one(sp.from) || undefined;
  const to = one(sp.to) || undefined;
  const page = Math.max(1, Number.parseInt(one(sp.page) ?? "1", 10) || 1);

  const [{ rows, total }, counts, byIntent] = await Promise.all([
    loadAdminInquiries({ q, status, intent, channel, from, to, page }),
    countInquiriesByStatus(intent),
    countByIntent(),
  ]);
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  // "All types": every status that has something in it (plus New, always).
  const chipStatuses = intent ? STATUSES_FOR[intent]
    : INQUIRY_STATUSES.filter((s) => s === "new" || s === status || counts[s] > 0);
  const filtered = Boolean(q || status || intent || channel || from || to);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (extra: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ type: intent, q, status, channel, from, to, page, ...extra })) {
      if (v !== undefined && v !== "" && !(k === "page" && v === 1)) p.set(k, String(v));
    }
    const s = p.toString();
    return s ? `/admin/inquiries?${s}` : "/admin/inquiries";
  };

  // Owner/Admin get tick boxes + "Delete selected" (D40); everyone else gets the plain list.
  const back = qs({});
  const list = (
    <ul className={`${canDelete ? "" : "mt-8 "}divide-y divide-line border-y border-line`}>
      {rows.map((r) => (
        <li key={r.id} className="flex items-start">
          {canDelete && <RowCheckbox id={r.id} label={`${r.ref} ${r.name ?? ""}`.trim()} />}
          <Link href={`/admin/inquiries/${r.id}`} className="group flex min-w-0 flex-1 items-start gap-4 py-4 transition-colors duration-500 hover:bg-paper-deep/50 sm:px-2">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-serif text-lg">{r.name || (r.phone ? prettyPhone(r.phone) : "Anonymous")}</span>
                {r.name && r.phone && <span className="text-sm text-ink-soft">{prettyPhone(r.phone)}</span>}
              </p>
              <p className="mt-1 truncate text-sm text-ink-soft">
                {r.productName ?? "Product removed"}{r.variantLabel ? ` · ${r.variantLabel}` : ""}
                {r.intent === "order" && r.quantity ? <span className="text-ink"> · Qty {r.quantity}</span> : null}
              </p>
              {r.message && <p className="mt-1 line-clamp-1 text-sm text-ink-faint">“{r.message}”</p>}
              <p className="mt-2 text-xs text-ink-faint">
                {r.ref} · {formatIst(r.createdAt)} · {INQUIRY_CHANNEL_LABEL[r.channel]}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <IntentBadge intent={r.intent} />
              <StatusBadge status={r.status} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="max-w-5xl">
      <p className="eyebrow">People</p>
      <h1 className="mt-3 font-serif text-4xl font-light lg:text-5xl">Orders & inquiries</h1>

      {/* Type tabs: which button the visitor pressed */}
      <nav aria-label="Type" className="mt-10 flex border-b border-line">
        {[
          { key: undefined, label: "All", n: byIntent.order + byIntent.inquiry },
          { key: "order" as const, label: "Orders", n: byIntent.order },
          { key: "inquiry" as const, label: "Inquiries", n: byIntent.inquiry },
        ].map((t) => {
          const active = t.key === intent;
          return (
            <Link key={t.label} href={qs({ type: t.key, status: undefined, page: 1 })} aria-current={active ? "page" : undefined}
              className={`-mb-px flex min-h-11 items-center gap-2 border-b px-4 text-sm transition-colors duration-500 ${active ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}>
              {t.label} <span className="text-xs text-ink-faint">{t.n}</span>
            </Link>
          );
        })}
      </nav>

      {/* Status tabs with counts */}
      <nav aria-label="Status" className="-mx-1 mt-4 flex gap-1 overflow-x-auto pb-1">
        {[{ key: undefined, label: "All", n: all }, ...chipStatuses.map((s) => ({ key: s, label: INQUIRY_STATUS_LABEL[s], n: counts[s] }))]
          .map((t) => {
            const active = t.key === status;
            return (
              <Link key={t.label} href={qs({ status: t.key, page: 1 })} aria-current={active ? "page" : undefined}
                className={`flex min-h-11 shrink-0 items-center gap-2 px-3 text-sm transition-colors duration-500 ${active ? "bg-paper-deep text-ink" : "text-ink-soft hover:text-ink"}`}>
                {t.label}
                <span className={`text-xs ${t.key === "new" && t.n > 0 ? "font-medium text-ink" : "text-ink-faint"}`}>{t.n}</span>
              </Link>
            );
          })}
      </nav>

      <form className="mt-6 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto_auto]" role="search">
        {intent && <input type="hidden" name="type" value={intent} />}
        {status && <input type="hidden" name="status" value={status} />}
        <label className="sr-only" htmlFor="q">Search inquiries</label>
        <input id="q" name="q" defaultValue={q} placeholder="Ref, name, mobile or product"
          className="h-11 w-full border border-line bg-transparent px-4 text-[15px] outline-none focus:border-ink" />
        <label className="sr-only" htmlFor="channel">How they asked</label>
        <select id="channel" name="channel" defaultValue={channel ?? ""} className={field}>
          <option value="">WhatsApp & call back</option>
          {INQUIRY_CHANNELS.map((c) => <option key={c} value={c}>{INQUIRY_CHANNEL_LABEL[c]}</option>)}
        </select>
        <div className="grid grid-cols-2 gap-3 sm:contents">
          <label className="flex items-center gap-2 text-xs text-ink-faint">
            From <input type="date" name="from" defaultValue={from} className={`${field} min-w-0 flex-1`} />
          </label>
          <label className="flex items-center gap-2 text-xs text-ink-faint">
            To <input type="date" name="to" defaultValue={to} className={`${field} min-w-0 flex-1`} />
          </label>
        </div>
        <button type="submit" className="btn btn-ghost min-h-11 px-5 text-[11px]">Filter</button>
      </form>

      {rows.length === 0 ? (
        <div className="mt-10 border border-line p-8">
          {filtered ? (
            <>
              <p className="font-serif text-2xl font-light">Nothing matches.</p>
              <Link href="/admin/inquiries" className="link-quiet mt-3 inline-block text-sm">Clear filters</Link>
            </>
          ) : (
            <>
              <p className="font-serif text-2xl font-light">Nothing here yet.</p>
              <p className="mt-2 text-sm text-ink-soft">
                When someone taps “Place order” or “Ask a question” on a product, it appears here — whether they chose WhatsApp or a call back.
              </p>
            </>
          )}
        </div>
      ) : (
        canDelete
          ? <BulkDeleteForm key={back} back={back} count={rows.length}>{list}</BulkDeleteForm>
          : list
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-ink-faint">
        <p>
          {total} {intent === "order" ? (total === 1 ? "order" : "orders") : intent === "inquiry" ? (total === 1 ? "inquiry" : "inquiries") : (total === 1 ? "item" : "items")}
          {filtered ? " found" : ""}
        </p>
        {pages > 1 && (
          <nav aria-label="Pages" className="flex items-center gap-4">
            {page > 1 ? <Link href={qs({ page: page - 1 })} className="link-quiet">← Previous</Link> : <span className="opacity-30">← Previous</span>}
            <span>Page {page} of {pages}</span>
            {page < pages ? <Link href={qs({ page: page + 1 })} className="link-quiet">Next →</Link> : <span className="opacity-30">Next →</span>}
          </nav>
        )}
      </div>
    </div>
  );
}
