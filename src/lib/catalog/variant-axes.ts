/**
 * Option names + values ("axes") of a product's variants, in the order the admin entered them.
 *
 * The database stores options as JSON, which does NOT keep key order ({"Size","Colour"} can come
 * back as {"Colour","Size"} or the other way round). Variants are saved in combination order
 * (Ivory/S, Ivory/M, Sage/S, Sage/M), where the FIRST option changes least often — so sorting the
 * option names by how often their value changes between neighbouring rows restores the order.
 * Pass the variants sorted by their sort order.
 */
export function orderedAxes(variants: { options: Record<string, string> }[]): { name: string; values: string[] }[] {
  const values = new Map<string, string[]>();
  const changes = new Map<string, number>();
  variants.forEach((v, i) => {
    for (const [k, val] of Object.entries(v.options)) {
      const list = values.get(k) ?? [];
      if (!list.includes(val)) list.push(val);
      values.set(k, list);
      if (i > 0 && variants[i - 1].options[k] !== val) changes.set(k, (changes.get(k) ?? 0) + 1);
    }
  });
  return [...values.entries()]
    .map(([name, vals]) => ({ name, values: vals, changes: changes.get(name) ?? 0 }))
    .toSorted((a, b) => a.changes - b.changes)
    .map(({ name, values: vals }) => ({ name, values: vals }));
}
