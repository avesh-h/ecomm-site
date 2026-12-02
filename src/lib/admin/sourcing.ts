import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SourceType } from "./sourcing-options";

/*
 * 🔒 Sourcing = where a product is bought and what it costs. PRIVATE: only owner, admin and
 * catalog manager may see it (capability "sourcing.view" + database RLS). It is never part
 * of any storefront_* view, so it can't reach the public website.
 */

export interface ProductSource {
  id: string;
  sourceType: SourceType;
  sourceName: string | null;
  sourceUrl: string | null;
  contactPhone: string | null;
  costPricePaise: number | null;
  notes: string | null;
}

export async function loadProductSources(productId: string): Promise<ProductSource[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("product_sourcing")
    .select("id, source_type, source_name, source_url, contact_phone, cost_price_paise, notes, created_at")
    .eq("product_id", productId)
    .order("created_at");
  if (error) throw new Error(`Could not load sourcing: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id, sourceType: r.source_type, sourceName: r.source_name, sourceUrl: r.source_url,
    contactPhone: r.contact_phone, costPricePaise: r.cost_price_paise, notes: r.notes,
  }));
}
