import { INQUIRY_STATUS_LABEL, type InquiryStatus } from "@/lib/admin/inquiry-options";

const STYLE: Record<InquiryStatus, string> = {
  new: "bg-ink text-paper",
  contacted: "border border-ink/40 text-ink",
  negotiating: "border border-ink/40 text-ink",
  converted: "bg-paper-deep text-ink",
  lost: "border border-line text-ink-faint",
  spam: "border border-line text-ink-faint line-through",
};

export function StatusBadge({ status }: { status: InquiryStatus }) {
  return (
    <span className={`eyebrow shrink-0 px-2 py-1 text-[9px] ${STYLE[status]}`}>{INQUIRY_STATUS_LABEL[status]}</span>
  );
}
