/** Product choices shared by the admin pages, the product form (browser) and the server actions. */

export const PRODUCT_STATUSES = ["draft", "active", "inactive", "archived"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
export const STATUS_LABEL: Record<ProductStatus, string> = {
  draft: "Draft",
  active: "Live",
  inactive: "Hidden",
  archived: "Archived",
};
export const STATUS_HINT: Record<ProductStatus, string> = {
  draft: "Draft — still working on it",
  active: "Live — shown on the website",
  inactive: "Hidden — off the website for now",
  archived: "Archived — no longer sold",
};

export const PRICE_MODES = ["show", "on_request", "hidden"] as const;
export type PriceMode = (typeof PRICE_MODES)[number];
export const PRICE_MODE_LABEL: Record<PriceMode, string> = {
  show: "Show the price",
  on_request: "“Price on request”",
  hidden: "Don’t mention price",
};

export const AVAILABILITIES = ["in_stock", "out_of_stock", "made_to_order", "coming_soon"] as const;
export type Availability = (typeof AVAILABILITIES)[number];

export const MAX_PHOTOS = 10;
