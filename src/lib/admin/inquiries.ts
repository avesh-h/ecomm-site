import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { normalizePhone } from "@/lib/phone";
import {
  INQUIRY_CHANNELS, INQUIRY_INTENTS, INQUIRY_STATUSES, type InquiryChannel, type InquiryIntent, type InquiryStatus,
} from "./inquiry-options";

/*
 * Admin → Inquiries loaders (Phase 3 · Part C). Everything is read with the signed-in staff
 * member's own session, so RLS decides: only owner/admin/sales_agent see inquiries.
 */

export const PAGE_SIZE = 30;

export interface AdminInquiryRow {
  id: string;
  ref: string;
  status: InquiryStatus;
  intent: InquiryIntent;
  quantity: number | null;
  switchedToOrderAt: string | null;
  channel: InquiryChannel;
  name: string | null;
  phone: string | null;
  message: string | null;
  productName: string | null;
  variantLabel: string | null;
  createdAt: string;
}

const LIST_COLUMNS = "id, ref_code, status, intent, quantity, switched_to_order_at, channel, name, phone_e164, message, product_name, variant_label, created_at";

type Row = {
  id: string; ref_code: string; status: InquiryStatus; intent: InquiryIntent; quantity: number | null;
  switched_to_order_at: string | null; channel: InquiryChannel; name: string | null;
  phone_e164: string | null; message: string | null; product_name: string | null; variant_label: string | null; created_at: string;
};

const toRow = (r: Row): AdminInquiryRow => ({
  id: r.id, ref: r.ref_code, status: r.status, intent: r.intent, quantity: r.quantity,
  switchedToOrderAt: r.switched_to_order_at, channel: r.channel, name: r.name, phone: r.phone_e164,
  message: r.message, productName: r.product_name, variantLabel: r.variant_label, createdAt: r.created_at,
});

/** Escapes LIKE wildcards so a search for "50%" means the text "50%". */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** India-time day ("2026-12-03") → start of that day in UTC. */
const istDayStart = (day: string) => new Date(`${day}T00:00:00+05:30`).toISOString();
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function loadAdminInquiries(opts: {
  q?: string;
  status?: InquiryStatus;
  intent?: InquiryIntent;
  channel?: InquiryChannel;
  from?: string; // India-time days, inclusive
  to?: string;
  productId?: string;
  page?: number;
}) {
  const supabase = await createSupabaseServerClient();
  const page = opts.page ?? 1;
  let query = supabase.from("inquiries").select(LIST_COLUMNS, { count: "exact" });

  if (opts.status) query = query.eq("status", opts.status);
  if (opts.intent && INQUIRY_INTENTS.includes(opts.intent)) query = query.eq("intent", opts.intent);
  if (opts.channel && INQUIRY_CHANNELS.includes(opts.channel)) query = query.eq("channel", opts.channel);
  if (opts.productId) query = query.eq("product_id", opts.productId);
  if (opts.from && DAY_RE.test(opts.from)) query = query.gte("created_at", istDayStart(opts.from));
  if (opts.to && DAY_RE.test(opts.to)) {
    const next = new Date(new Date(`${opts.to}T00:00:00+05:30`).getTime() + 86_400_000).toISOString();
    query = query.lt("created_at", next);
  }
  if (opts.q) {
    // Search the reference, the customer's name or number, and the product name. Only plain
    // characters are kept, so the text can't change the meaning of the filter.
    const text = opts.q.replace(/[^\p{L}\p{N} +\-]/gu, " ").trim().slice(0, 80);
    if (text) {
      const like = `%${likeEscape(text)}%`;
      const phone = normalizePhone(text);
      const ors = [`ref_code.ilike.${like}`, `name.ilike.${like}`, `product_name.ilike.${like}`];
      if (/^\+?\d{4,15}$/.test(phone.replace(/\s/g, ""))) ors.push(`phone_e164.ilike.%${phone.replace(/\D/g, "")}%`);
      query = query.or(ors.join(","));
    }
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) throw new Error(`Couldn't load inquiries: ${error.message}`);
  return { rows: ((data ?? []) as Row[]).map(toRow), total: count ?? 0 };
}

/** How many are in each status, optionally for one type only (for the filter chips). */
export async function countInquiriesByStatus(intent?: InquiryIntent) {
  const supabase = await createSupabaseServerClient();
  const counts = await Promise.all(
    INQUIRY_STATUSES.map(async (s) => {
      let q = supabase.from("inquiries").select("id", { count: "exact", head: true }).eq("status", s);
      if (intent) q = q.eq("intent", intent);
      const { count, error } = await q;
      if (error) throw new Error(`Couldn't count inquiries: ${error.message}`);
      return count ?? 0;
    }),
  );
  return Object.fromEntries(INQUIRY_STATUSES.map((s, i) => [s, counts[i]])) as Record<InquiryStatus, number>;
}

/** How many orders and inquiries there are (for the type tabs). */
export async function countByIntent() {
  const supabase = await createSupabaseServerClient();
  const [order, inquiry] = await Promise.all(INQUIRY_INTENTS.map(async (i) => {
    const { count, error } = await supabase.from("inquiries").select("id", { count: "exact", head: true }).eq("intent", i);
    if (error) throw new Error(`Couldn't count inquiries: ${error.message}`);
    return count ?? 0;
  }));
  return { order, inquiry } as Record<InquiryIntent, number>;
}

export type TimelineEntry =
  | { kind: "status"; id: string; at: string; by: string | null; from: InquiryStatus | null; to: InquiryStatus; switched: boolean }
  | { kind: "note"; id: string; at: string; by: string | null; body: string };

export interface AdminInquiry extends AdminInquiryRow {
  productId: string | null;
  productSlug: string | null;
  whatsappTo: string | null;
  sourcePath: string | null;
  contactId: string | null;
  /** Other inquiries from the same mobile number (newest first). */
  others: AdminInquiryRow[];
  timeline: TimelineEntry[];
}

export async function loadAdminInquiry(id: string): Promise<AdminInquiry | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createSupabaseServerClient();
  const { data: r, error } = await supabase
    .from("inquiries")
    .select(`${LIST_COLUMNS}, product_id, whatsapp_to, source_path, contact_id, products(slug)`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load inquiry: ${error.message}`); // a real failure, not "not found"
  if (!r) return null;

  const [history, notes, others, staff] = await Promise.all([
    supabase.from("inquiry_status_history").select("id, from_status, to_status, changed_by, created_at, switched_to_order").eq("inquiry_id", id),
    supabase.from("inquiry_notes").select("id, body, staff_id, created_at").eq("inquiry_id", id),
    r.contact_id
      ? supabase.from("inquiries").select(LIST_COLUMNS).eq("contact_id", r.contact_id).neq("id", id)
          .order("created_at", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] }),
    supabase.from("staff_directory").select("id, full_name"),
  ]);
  const sideError = history.error ?? notes.error ?? ("error" in others ? others.error : null) ?? staff.error;
  if (sideError) throw new Error(`Could not load inquiry details: ${sideError.message}`);

  const names = new Map((staff.data ?? []).map((s) => [s.id as string, s.full_name as string]));
  const who = (sid: string | null) => (sid ? names.get(sid) ?? "Former staff" : null);
  const timeline: TimelineEntry[] = [
    ...(history.data ?? []).map((h) => ({
      kind: "status" as const, id: h.id, at: h.created_at, by: who(h.changed_by), from: h.from_status, to: h.to_status,
      switched: Boolean(h.switched_to_order),
    })),
    ...(notes.data ?? []).map((n) => ({ kind: "note" as const, id: n.id, at: n.created_at, by: who(n.staff_id), body: n.body })),
  ].sort((a, b) => b.at.localeCompare(a.at)); // newest first

  const product = r.products as unknown as { slug: string } | null;
  return {
    ...toRow(r as Row),
    productId: r.product_id,
    productSlug: product?.slug ?? null,
    whatsappTo: r.whatsapp_to,
    sourcePath: r.source_path,
    contactId: r.contact_id,
    others: ((others.data ?? []) as Row[]).map(toRow),
    timeline,
  };
}
