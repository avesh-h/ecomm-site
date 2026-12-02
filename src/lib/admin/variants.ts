import { orderedAxes } from "@/lib/catalog/variant-axes";
import type { Availability } from "./product-options";

/*
 * Product variants (shared by the admin form in the browser and the save action on the server).
 * A product has up to 3 options ("axes"), e.g. Colour: Ivory, Sage · Size: S, M, L.
 * Every combination is one variant row with its own optional price, availability and stock.
 */

export const MAX_AXES = 3;
export const MAX_VALUES = 20;
export const MAX_COMBOS = 100;

export interface VariantAxis {
  name: string;
  values: string[];
}

export interface VariantRowInput {
  options: Record<string, string>;
  price: string; // rupees as typed; "" = same as the product price
  availability: Availability;
  stock: string; // used only when stock is tracked
  active: boolean; // false = not offered (hidden on the website)
}

/** All combinations of the axes' values, in order: Ivory/S, Ivory/M, … */
export function combinations(axes: VariantAxis[]): Record<string, string>[] {
  const usable = axes.filter((a) => a.name.trim() && a.values.length);
  if (!usable.length) return [];
  return usable.reduce<Record<string, string>[]>(
    (acc, axis) => acc.flatMap((combo) => axis.values.map((value) => ({ ...combo, [axis.name.trim()]: value }))),
    [{}],
  );
}

/** Same options → same key, whatever the key order ({Size,Colour} = {Colour,Size}). */
export const optionsKey = (o: Record<string, string>) =>
  JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));

/** "Ivory / M" */
export const optionsLabel = (axes: VariantAxis[], o: Record<string, string>) =>
  axes.map((a) => o[a.name.trim()]).filter(Boolean).join(" / ");

/** Rebuild the option list from saved variants (sorted by sort order), in the order they were entered. */
export const axesFromVariants = (variants: { options: Record<string, string> }[]): VariantAxis[] => orderedAxes(variants);
