/* Inquiry/order types, statuses and channels (shared by admin pages and server actions). */

/** Which button the visitor pressed (decision D34). Staff can switch inquiry → order. */
export const INQUIRY_INTENTS = ["order", "inquiry"] as const;
export type InquiryIntent = (typeof INQUIRY_INTENTS)[number];

export const INQUIRY_INTENT_LABEL: Record<InquiryIntent, string> = { order: "Order", inquiry: "Inquiry" };

/** Every status the database knows. Which ones apply depends on the type (below). */
export const INQUIRY_STATUSES = [
  "new", "contacted", "negotiating", "converted", "lost",
  "confirmed", "shipped", "delivered", "cancelled", "spam",
] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

/**
 * Status steps per type (D29 + D34). Must match the database rule `inquiries_status_fits_intent`.
 * "converted" is shown as "Completed".
 */
export const STATUSES_FOR: Record<InquiryIntent, readonly InquiryStatus[]> = {
  inquiry: ["new", "contacted", "negotiating", "converted", "lost", "spam"],
  order: ["new", "confirmed", "shipped", "delivered", "cancelled", "spam"],
};

export const statusFits = (intent: InquiryIntent, status: InquiryStatus) => STATUSES_FOR[intent].includes(status);

export const INQUIRY_STATUS_LABEL: Record<InquiryStatus, string> = {
  new: "New",
  contacted: "Contacted",
  negotiating: "Negotiating",
  converted: "Completed",
  lost: "Lost",
  confirmed: "Confirmed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  spam: "Spam",
};

export const INQUIRY_STATUS_HINT: Record<InquiryStatus, string> = {
  new: "Nobody has replied yet",
  contacted: "We replied or called",
  negotiating: "Talking price, size or delivery",
  converted: "Sold",
  lost: "They didn't buy",
  confirmed: "Price & delivery agreed",
  shipped: "On its way",
  delivered: "They have it",
  cancelled: "Order called off",
  spam: "Not real",
};

export const INQUIRY_CHANNELS = ["whatsapp", "callback"] as const;
export type InquiryChannel = (typeof INQUIRY_CHANNELS)[number];

export const INQUIRY_CHANNEL_LABEL: Record<InquiryChannel, string> = { whatsapp: "WhatsApp", callback: "Call back" };

/** Most an order form accepts in one go (bigger orders: "write it in the message"). */
export const MAX_ORDER_QTY = 99;
