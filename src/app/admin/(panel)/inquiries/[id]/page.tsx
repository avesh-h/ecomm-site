import type { Metadata } from "next";
import { SubmitButton } from "@/components/admin/submit-button";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadAdminInquiry } from "@/lib/admin/inquiries";
import {
  INQUIRY_CHANNEL_LABEL, INQUIRY_INTENT_LABEL, INQUIRY_STATUS_HINT, INQUIRY_STATUS_LABEL, STATUSES_FOR,
} from "@/lib/admin/inquiry-options";
import { formatIst } from "@/lib/admin/time";
import { can } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/staff";
import { prettyPhone, waDigits } from "@/lib/phone";
import { setInquiryStatus, switchToOrder } from "../actions";
import { IntentBadge, StatusBadge } from "../status-badge";
import { DeleteInquiryForm } from "./delete-form";
import { NoteForm } from "./note-form";

export const metadata: Metadata = { title: "Order / inquiry" };

export default async function InquiryPage({ params }: PageProps<"/admin/inquiries/[id]">) {
  const staff = await requireStaff("inquiries.manage");
  const { id } = await params;
  const inq = await loadAdminInquiry(id);
  if (!inq) notFound();

  const order = inq.intent === "order";
  const firstName = inq.name?.split(" ")[0];
  const item = `${inq.productName ?? "our product"}${inq.variantLabel ? ` (${inq.variantLabel})` : ""}`;
  const reply = [
    order
      ? `Hi${firstName ? ` ${firstName}` : ""}! Thank you for your order of ${item}${inq.quantity && inq.quantity > 1 ? ` × ${inq.quantity}` : ""}.`
      : `Hi${firstName ? ` ${firstName}` : ""}! Thank you for your inquiry about ${item}.`,
    `Ref: ${inq.ref}`,
  ].join("\n");
  const waUrl = inq.phone ? `https://wa.me/${waDigits(inq.phone)}?text=${encodeURIComponent(reply)}` : null;

  return (
    <div className="max-w-5xl">
      <Link href="/admin/inquiries" className="eyebrow link-quiet inline-flex min-h-11 items-center">← Orders & inquiries</Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">{inq.ref} · {INQUIRY_CHANNEL_LABEL[inq.channel]}</p>
          <h1 className="mt-3 font-serif text-4xl font-light lg:text-5xl">
            {inq.name || (inq.phone ? prettyPhone(inq.phone) : "Anonymous visitor")}
          </h1>
          <p className="mt-2 text-sm text-ink-faint">{formatIst(inq.createdAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <IntentBadge intent={inq.intent} />
          <StatusBadge status={inq.status} />
        </div>
      </div>

      {/* Phones: customer → status → notes. Desktop: status sits in a right-hand column. */}
      <div className="mt-10 grid items-start gap-10 lg:grid-cols-[1fr_20rem]">
          {/* Customer + what they asked about */}
          <section aria-labelledby="h-customer" className="border border-line p-6 lg:col-start-1 lg:row-start-1">
            <h2 id="h-customer" className="eyebrow">Customer</h2>
            {inq.phone ? (
              <>
                <p className="mt-3 font-serif text-2xl font-light">{prettyPhone(inq.phone)}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <a href={`tel:${inq.phone}`} className="btn btn-solid">Call</a>
                  {waUrl && <a href={waUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">WhatsApp</a>}
                </div>
              </>
            ) : (
              <p className="mt-3 text-sm text-ink-soft">
                No number given — they chose to message on WhatsApp
                {inq.whatsappTo ? <> (to {prettyPhone(inq.whatsappTo)})</> : null}. Look for reference <strong className="font-medium">{inq.ref}</strong> in that chat.
              </p>
            )}

            <dl className="mt-6 grid gap-x-6 gap-y-4 border-t border-line pt-6 text-sm sm:grid-cols-[8rem_1fr]">
              <dt className="eyebrow text-[10px]">Product</dt>
              <dd>
                {inq.productName ?? "Product removed"}{inq.variantLabel ? ` · ${inq.variantLabel}` : ""}
                {inq.productId && (
                  <span className="mt-1 flex flex-wrap gap-4 text-xs">
                    {can(staff.role, "catalog.manage") && <Link href={`/admin/products/${inq.productId}`} className="link-quiet">Edit product</Link>}
                    {inq.productSlug && <a href={`/p/${inq.productSlug}`} target="_blank" rel="noopener noreferrer" className="link-quiet">View on website ↗</a>}
                    <Link href={`/admin/inquiries?q=${encodeURIComponent(inq.productName ?? "")}`} className="link-quiet">All inquiries for it</Link>
                  </span>
                )}
              </dd>
              {order && (
                <>
                  <dt className="eyebrow text-[10px]">Quantity</dt>
                  <dd>{inq.quantity ?? <span className="text-ink-faint">Not given — ask them</span>}</dd>
                </>
              )}
              <dt className="eyebrow text-[10px]">Message</dt>
              <dd className="whitespace-pre-line">{inq.message || <span className="text-ink-faint">No message</span>}</dd>
              {inq.channel === "whatsapp" && inq.whatsappTo && (
                <>
                  <dt className="eyebrow text-[10px]">Sent to</dt>
                  <dd>{prettyPhone(inq.whatsappTo)} <span className="text-ink-faint">(WhatsApp)</span></dd>
                </>
              )}
            </dl>
          </section>

        <aside className="space-y-10 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <section aria-labelledby="h-status">
            <h2 id="h-status" className="eyebrow">{INQUIRY_INTENT_LABEL[inq.intent]} status</h2>
            <form action={setInquiryStatus} className="mt-4 grid gap-1">
              <input type="hidden" name="id" value={inq.id} />
              {STATUSES_FOR[inq.intent].map((s) => {
                const current = s === inq.status;
                return (
                  <SubmitButton key={s} name="status" value={s} disabled={current} aria-pressed={current}
                    className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 text-left text-sm transition-colors duration-500 disabled:cursor-default ${current ? "bg-paper-deep text-ink" : "text-ink-soft hover:bg-paper-deep/50 hover:text-ink"}`}>
                    <span>{INQUIRY_STATUS_LABEL[s]}</span>
                    <span className="text-xs text-ink-faint">{current ? "Current" : INQUIRY_STATUS_HINT[s]}</span>
                  </SubmitButton>
                );
              })}
            </form>
            {order ? (
              inq.switchedToOrderAt && (
                <p className="mt-4 text-xs text-ink-faint">Started as a question · switched to an order {formatIst(inq.switchedToOrderAt)}</p>
              )
            ) : (
              <form action={switchToOrder} className="mt-6 border-t border-line pt-6">
                <input type="hidden" name="id" value={inq.id} />
                <p className="text-sm text-ink-soft">Did they decide to buy?</p>
                <SubmitButton className="btn btn-ghost mt-3 w-full" pendingText="Switching…">Switch to order</SubmitButton>
                <p className="mt-2 text-xs text-ink-faint">Becomes an order with status Confirmed. Notes and history stay. Can’t be undone.</p>
              </form>
            )}
          </section>

          {inq.others.length > 0 && (
            <section aria-labelledby="h-others">
              <h2 id="h-others" className="eyebrow">Earlier from this number</h2>
              <ul className="mt-4 divide-y divide-line border-y border-line">
                {inq.others.map((o) => (
                  <li key={o.id}>
                    <Link href={`/admin/inquiries/${o.id}`} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm hover:text-ink">
                      <span className="min-w-0">
                        <span className="block truncate">{o.productName ?? "Product removed"}</span>
                        <span className="text-xs text-ink-faint">{formatIst(o.createdAt)}</span>
                      </span>
                      <StatusBadge status={o.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {can(staff.role, "inquiries.delete") && <DeleteInquiryForm id={inq.id} what={order ? "order" : "inquiry"} />}
        </aside>

          {/* Notes + status changes, newest first */}
          <section aria-labelledby="h-timeline" className="lg:col-start-1 lg:row-start-2">
            <h2 id="h-timeline" className="eyebrow">Notes & history</h2>
            <NoteForm id={inq.id} />
            <ol className="mt-8 space-y-6 border-l border-line pl-6">
              {inq.timeline.map((t) => (
                <li key={t.id} className="relative">
                  <span aria-hidden className={`absolute -left-[29px] top-1.5 size-2 rounded-full ${t.kind === "note" ? "bg-ink" : "border border-ink-faint bg-paper"}`} />
                  {t.kind === "note" ? (
                    <p className="whitespace-pre-line text-[15px] leading-relaxed">{t.body}</p>
                  ) : (
                    <p className="text-sm text-ink-soft">
                      {t.from === null ? `${order && !inq.switchedToOrderAt ? "Order" : "Inquiry"} received`
                        : t.switched ? <><span className="text-ink">Switched to order</span> · {INQUIRY_STATUS_LABEL[t.from]} → <span className="text-ink">{INQUIRY_STATUS_LABEL[t.to]}</span></>
                        : <>Status: {INQUIRY_STATUS_LABEL[t.from]} → <span className="text-ink">{INQUIRY_STATUS_LABEL[t.to]}</span></>}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-ink-faint">{t.by ?? (t.kind === "status" && t.from === null ? "Website" : "—")} · {formatIst(t.at)}</p>
                </li>
              ))}
            </ol>
          </section>
      </div>
    </div>
  );
}
