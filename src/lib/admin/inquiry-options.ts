/* Inquiry statuses and channels (shared by admin pages and server actions). */

/** Fixed pipeline (decision D29). "converted" is shown as "Completed". */
export const INQUIRY_STATUSES = ["new", "contacted", "negotiating", "converted", "lost", "spam"] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export const INQUIRY_STATUS_LABEL: Record<InquiryStatus, string> = {
  new: "New",
  contacted: "Contacted",
  negotiating: "Negotiating",
  converted: "Completed",
  lost: "Lost",
  spam: "Spam",
};

export const INQUIRY_STATUS_HINT: Record<InquiryStatus, string> = {
  new: "Nobody has replied yet",
  contacted: "We replied or called",
  negotiating: "Talking price, size or delivery",
  converted: "Sold",
  lost: "They didn't buy",
  spam: "Not a real inquiry",
};

export const INQUIRY_CHANNELS = ["whatsapp", "callback"] as const;
export type InquiryChannel = (typeof INQUIRY_CHANNELS)[number];

export const INQUIRY_CHANNEL_LABEL: Record<InquiryChannel, string> = { whatsapp: "WhatsApp", callback: "Call back" };
