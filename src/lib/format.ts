const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** 49900 → "₹499". Prices are stored as integer paise to avoid float errors. */
export function formatPaise(paise: number): string {
  return inr.format(paise / 100);
}

export const availabilityLabel = {
  in_stock: "In stock",
  out_of_stock: "Currently unavailable",
  made_to_order: "Made to order",
  coming_soon: "Coming soon",
} as const;
