import {
  INQUIRY_INTENT_LABEL, INQUIRY_STATUS_LABEL, type InquiryIntent, type InquiryStatus,
} from "@/lib/admin/inquiry-options";

const STYLE: Record<InquiryStatus, string> = {
  new: "bg-ink text-paper",
  contacted: "border border-ink/40 text-ink",
  negotiating: "border border-ink/40 text-ink",
  converted: "bg-paper-deep text-ink",
  lost: "border border-line text-ink-faint",
  confirmed: "border border-ink/40 text-ink",
  shipped: "border border-ink/40 text-ink",
  delivered: "bg-paper-deep text-ink",
  cancelled: "border border-line text-ink-faint",
  spam: "border border-line text-ink-faint line-through",
};

export function StatusBadge({ status }: { status: InquiryStatus }) {
  return (
    <span className={`eyebrow shrink-0 px-2 py-1 text-[9px] ${STYLE[status]}`}>{INQUIRY_STATUS_LABEL[status]}</span>
  );
}

/** "Order" (gold) or "Inquiry" (plain): which button the visitor pressed (D34). */
export function IntentBadge({ intent }: { intent: InquiryIntent }) {
  return (
    <span data-intent={intent} className={`eyebrow shrink-0 px-2 py-1 text-[9px] ${
      intent === "order" ? "bg-accent text-paper" : "border border-line text-ink-soft"
    }`}>
      {INQUIRY_INTENT_LABEL[intent]}
    </span>
  );
}
