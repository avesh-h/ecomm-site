/**
 * Storefront catalog types — mirror the public `storefront_*` views in Supabase
 * (supabase/migrations/…_initial_schema.sql). Only public-safe fields live here.
 */
export type PriceMode = "show" | "on_request" | "hidden";
export type Availability = "in_stock" | "out_of_stock" | "made_to_order" | "coming_soon";

export interface Category {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  /** Full path, e.g. "fashion/women/suit-materials" → URL /c/fashion/women/suit-materials */
  path: string;
  depth: number;
  description: string | null;
  sortOrder: number;
  /** Cover image for category tiles. Falls back to the first product image. */
  image: ProductImage | null;
  seoTitle: string | null;
  seoDescription: string | null;
  /** WhatsApp number for inquiries set on this category (null = ask the parent / site default). */
  inquiryWhatsapp: string | null;
}

export interface ProductImage {
  id: string;
  /**
   * Base URL of the pre-sized WebP files in Supabase Storage, without width/extension
   * (…/products/<id> → <id>-600.webp, <id>-900.webp, <id>-1200.webp).
   * NULL = no photo yet: a soft colour plate is shown instead.
   */
  src: string | null;
  alt: string;
  width: number;
  height: number;
  /** Background colour shown while the photo loads (or instead of it, if no photo). */
  tone?: string;
}

export interface ProductVariant {
  id: string;
  options: Record<string, string>;
  /** Already NULL when the product's price is not public. */
  pricePaise: number | null;
  availability: Availability;
}

export interface ProductAttribute {
  name: string;
  value: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  shortDescription: string | null;
  description: string | null;
  primaryCategoryId: string;
  categoryIds: string[];
  brand: string | null;
  priceMode: PriceMode;
  /** NULL unless priceMode = "show" (enforced by the database view). */
  pricePaise: number | null;
  compareAtPricePaise: number | null;
  availability: Availability;
  isFeatured: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  /** The product's own inquiry WhatsApp number (null = use its category / site default). */
  inquiryWhatsapp: string | null;
  images: ProductImage[];
  variants: ProductVariant[];
  attributes: ProductAttribute[];
  createdAt: string;
  updatedAt: string;
}

export interface Edit {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  productIds: string[];
}

/** The one interface every storefront page uses (implemented by supabase-source.ts). */
/** One page of a category listing (D38). `total` = all matching products, not just this page. */
export interface CategoryPage {
  products: Product[];
  total: number;
}

export interface CatalogSource {
  listCategories(): Promise<Category[]>;
  listProducts(): Promise<Product[]>;
  /** One page of the live products in these categories, newest first. Empty page → total 0. */
  categoryPage(categoryIds: string[], limit: number, offset: number): Promise<CategoryPage>;
  listEdits(): Promise<Edit[]>;
  /** Site default WhatsApp number for inquiries (Admin → Settings). */
  siteWhatsapp(): Promise<string | null>;
}
