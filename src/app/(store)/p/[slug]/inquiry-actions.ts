"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { MAX_ORDER_QTY } from "@/lib/admin/inquiry-options";
import { createInquiry } from "@/lib/inquiries/create";
import { optionalPhone } from "@/lib/phone";
import { cleanLine, cleanMultiline } from "@/lib/text";

/*
 * Public server action: save an order or inquiry (D34) from the product page (no sign-in needed).
 * Spam protection: hidden "company" field (bots fill it, people never see it), a minimum
 * time since the sheet opened, and per-visitor / per-phone rate limits (see createInquiry).
 */

export type InquiryState =
  | undefined
  | { error?: string; fieldErrors?: Record<string, string[]> }
  | { ok: true; ref: string; waUrl: string | null; phone: string | null; channel: "whatsapp" | "callback"; intent: "order" | "inquiry" };

const MIN_SECONDS = 1.5; // humans take longer than this to fill the sheet

const schema = z.object({
  productId: z.uuid(),
  variantId: z.union([z.uuid(), z.literal("")]).transform((v) => v || null),
  intent: z.enum(["order", "inquiry"]),
  // Orders only (the field isn't in the "ask a question" form). Whole number 1–99.
  quantity: z.union([z.literal(""), z.string().regex(/^\d{1,3}$/, "Enter a number").transform(Number)
    .pipe(z.number().int().min(1, "At least 1").max(MAX_ORDER_QTY, `Up to ${MAX_ORDER_QTY} — for more, add it to the message`))])
    .transform((v) => (v === "" ? null : v)),
  channel: z.enum(["whatsapp", "callback"]),
  phone: optionalPhone,
  name: z.string().max(500).transform(cleanLine).pipe(z.string().max(120, "Keep your name under 120 characters"))
    .transform((v) => v || null),
  message: z.string().max(4000).transform(cleanMultiline).pipe(z.string().max(1000, "Keep the message under 1,000 characters"))
    .transform((v) => v || null),
  company: z.string().max(0), // honeypot: must stay empty
  // When the sheet was opened (ms). Must be a real, recent-ish time: missing or made-up values are refused.
  openedAt: z.string().regex(/^\d{13}$/).transform(Number),
});

export async function submitInquiry(_prev: InquiryState, formData: FormData): Promise<InquiryState> {
  const text = (k: string) => (formData.get(k) as string | null) ?? "";
  const parsed = schema.safeParse({
    productId: text("productId"), variantId: text("variantId"), channel: text("channel"),
    intent: text("intent"), quantity: text("quantity").trim(),
    phone: text("phone"), name: text("name"), message: text("message"),
    company: text("company"), openedAt: text("openedAt"),
  });
  if (!parsed.success) {
    const fe = z.flattenError(parsed.error).fieldErrors as Record<string, string[]>;
    if (fe.company || fe.productId || fe.channel || fe.intent || fe.openedAt) return { error: "Something went wrong. Please reload the page and try again." };
    return { fieldErrors: fe };
  }
  const v = parsed.data;
  if (v.channel === "callback" && !v.phone) {
    return { fieldErrors: { phone: ["Add your mobile number so we can call you back"] } };
  }
  if (v.intent === "inquiry") v.quantity = null;
  const age = Date.now() - v.openedAt;
  if (age < MIN_SECONDS * 1000) return { error: "That was quick! Please wait a moment and try again." };
  if (age > 24 * 60 * 60 * 1000) return { error: "This page has been open a long time. Please reload it and try again." };

  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "unknown";
  let sourcePath: string | null = null;
  try { sourcePath = new URL(h.get("referer") ?? "").pathname.slice(0, 300); } catch { /* none */ }

  const result = await createInquiry({ ...v, sourcePath, ip });
  if (!result.ok) {
    const messages = {
      rate_limited: "You’ve sent several inquiries just now. Please wait a few minutes, or message us on WhatsApp.",
      busy: "We’re receiving a lot of inquiries right now. Please try again in a few minutes.",
      not_found: "This product isn’t available any more. Please reload the page.",
      sold_out: "Sorry, this has just sold out. Reload the page to ask when it’s back.",
      no_number: "WhatsApp isn’t set up for this product yet — please choose “Request a call back”.",
      failed: "We couldn’t send your inquiry. Please try again.",
    } as const;
    return { error: messages[result.reason] };
  }
  return { ok: true, ref: result.ref, waUrl: result.waUrl, phone: result.phone, channel: v.channel, intent: v.intent };
}
