import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ProductStatus } from "./product-options";
import type { CategoryMargin } from "./pricing";

/*
 * 🔒 Category margins (D42). PRIVATE: call only after checking the "sourcing.view" capability.
 * The database enforces it again (RLS on category_pricing; the preview function answers only
 * owner / admin / catalog manager).
 */

/** Every category with its own margin (null = uses its parent's). */
export async function loadCategoryMargins(): Promise<CategoryMargin[]> {
  const supabase = await createSupabaseServerClient();
  const [cats, margins] = await Promise.all([
    supabase.from("categories").select("id, parent_id, name"),
    supabase.from("category_pricing").select("category_id, margin_percent"),
  ]);
  if (cats.error) throw new Error(`Could not load categories: ${cats.error.message}`);
  if (margins.error) throw new Error(`Could not load category margins: ${margins.error.message}`);
  const byCategory = new Map(margins.data.map((m) => [m.category_id as string, Number(m.margin_percent)]));
  return cats.data.map((c) => ({ id: c.id, parentId: c.parent_id, name: c.name, margin: byCategory.get(c.id) ?? null }));
}

export type MarginChangeKind = "change" | "same" | "own" | "no_source" | "no_margin" | "too_low";

export interface MarginChange {
  productId: string;
  productName: string;
  productStatus: ProductStatus;
  categoryName: string;
  kind: MarginChangeKind;
  oldPricePaise: number | null;
  newPricePaise: number | null;
  clearsWas: boolean;
  variantPrices: number;
}

/** What setting this category's margin (null = use the parent's) would do, plus its fingerprint. */
export async function loadMarginPreview(categoryId: string, margin: number | null) {
  const supabase = await createSupabaseServerClient();
  const args = { p_category: categoryId, p_margin: margin };
  const [rows, fp] = await Promise.all([
    supabase.rpc("category_margin_changes", args),
    supabase.rpc("category_margin_fingerprint", args),
  ]);
  if (rows.error) throw new Error(`Could not work out the new prices: ${rows.error.message}`);
  if (fp.error) throw new Error(`Could not work out the new prices: ${fp.error.message}`);
  type Row = {
    product_id: string; product_name: string; product_status: ProductStatus; category_name: string; kind: MarginChangeKind;
    old_price_paise: number | null; new_price_paise: number | null; clears_was: boolean; variant_prices: number;
  };
  const changes: MarginChange[] = (rows.data as Row[]).map((r) => ({
    productId: r.product_id, productName: r.product_name, productStatus: r.product_status, categoryName: r.category_name,
    kind: r.kind, oldPricePaise: r.old_price_paise, newPricePaise: r.new_price_paise, clearsWas: r.clears_was,
    variantPrices: r.variant_prices,
  }));
  return { changes, fingerprint: fp.data as string };
}
