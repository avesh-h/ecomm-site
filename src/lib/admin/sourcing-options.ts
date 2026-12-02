/** Where a product can be bought from (matches the `source_type` database enum). Shared by browser + server. */
export const SOURCE_TYPES = ["amazon", "flipkart", "local_shop", "wholesaler", "manufacturer", "other"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];
export const SOURCE_LABEL: Record<SourceType, string> = {
  amazon: "Amazon",
  flipkart: "Flipkart",
  local_shop: "Local shop",
  wholesaler: "Wholesaler",
  manufacturer: "Manufacturer",
  other: "Other",
};
