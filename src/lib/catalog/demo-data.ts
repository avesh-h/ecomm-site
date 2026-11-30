import type { CatalogSource, Category, Edit, Product, ProductImage } from "./types";

/**
 * DEMO CATALOG — for design review only (Phase 1). Replaced by Supabase in Phase 2.
 * Images are colour "plates" (no photography yet). The whole site is noindex until launch.
 */

const c = (
  id: string, parentId: string | null, name: string, slug: string, path: string,
  description: string | null = null, sortOrder = 0,
): Category => ({
  id, parentId, name, slug, path, depth: path.split("/").length - 1, description, sortOrder,
  seoTitle: null, seoDescription: null,
});

const categories: Category[] = [
  c("fashion", null, "Fashion", "fashion", "fashion",
    "Clothing and accessories chosen for how they wear, not just how they look.", 0),
  c("women", "fashion", "Women", "women", "fashion/women", "Suits, separates and the materials to make them.", 0),
  c("suits", "women", "Suits", "suits", "fashion/women/suits", "Unstitched and ready suits in natural fabrics.", 0),
  c("suit-materials", "women", "Suit Materials", "suit-materials", "fashion/women/suit-materials",
    "Laces, buttons and trims — the small details that finish a suit.", 1),
  c("men", "fashion", "Men", "men", "fashion/men", "Everyday essentials, quietly made.", 1),
  c("track-pants", "men", "Track Pants", "track-pants", "fashion/men/track-pants", null, 0),
  c("watches", "fashion", "Watches", "watches", "fashion/watches", "Considered timepieces for every day.", 2),
  c("home", null, "Home Decor", "home-decor", "home-decor",
    "Objects for slower, softer rooms.", 1),
  c("ceramics", "home", "Ceramics", "ceramics", "home-decor/ceramics", "Hand-thrown and glazed in small batches.", 0),
  c("textiles", "home", "Textiles", "textiles", "home-decor/textiles", "Cushions, throws and runners.", 1),
  c("gadgets", null, "Gadgets", "gadgets", "gadgets", "Useful technology that earns its place on the desk.", 2),
];

const img = (id: string, alt: string, tone: string): ProductImage => ({
  id, src: null, alt, width: 1200, height: 1500, tone,
});

const now = "2026-11-30T00:00:00.000Z";
const p = (x: Partial<Product> & Pick<Product, "id" | "name" | "slug" | "primaryCategoryId">): Product => ({
  shortDescription: null, description: null, categoryIds: [x.primaryCategoryId], brand: null,
  priceMode: "show", pricePaise: null, compareAtPricePaise: null, availability: "in_stock",
  isFeatured: false, images: [], variants: [], attributes: [], createdAt: now, updatedAt: now,
  ...x,
});

const products: Product[] = [
  p({
    id: "p1", name: "Chanderi Unstitched Suit", slug: "chanderi-unstitched-suit", primaryCategoryId: "suits",
    shortDescription: "Soft chanderi with a hand-block dupatta. Bas apne naap se silwaiye.",
    description: "A three-piece unstitched set in lightweight chanderi silk-cotton. The kurta fabric carries a subtle sheen; the dupatta is hand-block printed in Bagru. Leaves room for your own tailoring.",
    pricePaise: 289900, compareAtPricePaise: 329900, isFeatured: true,
    images: [img("i1", "Ivory chanderi suit fabric folded", "#d9cbb3"), img("i1b", "Detail of hand-block dupatta", "#c9b08e"), img("i1c", "Suit set laid flat", "#e6dccb")],
    variants: [
      { id: "v1", options: { Colour: "Ivory" }, pricePaise: 289900, availability: "in_stock" },
      { id: "v2", options: { Colour: "Sage" }, pricePaise: 289900, availability: "in_stock" },
      { id: "v3", options: { Colour: "Rose" }, pricePaise: 299900, availability: "made_to_order" },
    ],
    attributes: [{ name: "Fabric", value: "Chanderi silk-cotton" }, { name: "Pieces", value: "Kurta, salwar, dupatta" }, { name: "Length", value: "2.5 m kurta fabric" }],
  }),
  p({
    id: "p2", name: "Cotton Lace Trim, Scalloped", slug: "cotton-lace-trim-scalloped", primaryCategoryId: "suit-materials",
    shortDescription: "A soft scalloped edge for necklines and dupattas.",
    description: "Pure cotton crochet lace with a scalloped edge. Takes dye well and softens with every wash.",
    pricePaise: 34900, isFeatured: true,
    images: [img("i2", "Roll of ivory scalloped lace", "#ece4d6"), img("i2b", "Lace detail", "#ddd2bf")],
    variants: [
      { id: "v4", options: { Width: "2 cm" }, pricePaise: 34900, availability: "in_stock" },
      { id: "v5", options: { Width: "4 cm" }, pricePaise: 49900, availability: "in_stock" },
    ],
    attributes: [{ name: "Material", value: "100% cotton" }, { name: "Pack", value: "9 metres" }],
  }),
  p({
    id: "p3", name: "Mother-of-Pearl Button Set", slug: "mother-of-pearl-button-set", primaryCategoryId: "suit-materials",
    shortDescription: "Twelve shell buttons with a quiet lustre.",
    priceMode: "on_request",
    images: [img("i3", "Mother-of-pearl buttons on linen", "#e8e2d8")],
    attributes: [{ name: "Material", value: "Natural shell" }, { name: "Pack", value: "12 pieces" }, { name: "Size", value: "11 mm" }],
  }),
  p({
    id: "p4", name: "Gota Patti Border", slug: "gota-patti-border", primaryCategoryId: "suit-materials",
    shortDescription: "Traditional gota work, ready to stitch.",
    pricePaise: 59900, availability: "made_to_order",
    images: [img("i4", "Gold gota patti border", "#cdb68a")],
  }),
  p({
    id: "p5", name: "Everyday Track Pant", slug: "everyday-track-pant", primaryCategoryId: "track-pants",
    shortDescription: "Brushed cotton terry. Tapered, unhurried.",
    pricePaise: 149900, isFeatured: true,
    images: [img("i5", "Charcoal track pant folded", "#5d5a55"), img("i5b", "Track pant waistband detail", "#77736c")],
    variants: ["S", "M", "L", "XL"].flatMap((size, i) => [
      { id: `v6${i}`, options: { Colour: "Charcoal", Size: size }, pricePaise: 149900, availability: "in_stock" as const },
      { id: `v7${i}`, options: { Colour: "Oat", Size: size }, pricePaise: 149900, availability: size === "XL" ? "out_of_stock" as const : "in_stock" as const },
    ]),
    attributes: [{ name: "Fabric", value: "Cotton terry, 320 gsm" }, { name: "Fit", value: "Relaxed, tapered" }],
  }),
  p({
    id: "p6", name: "Field Watch, 38 mm", slug: "field-watch-38mm", primaryCategoryId: "watches",
    shortDescription: "A clean dial, sapphire glass and a canvas strap.",
    brand: "Atelier", pricePaise: 849900, isFeatured: true,
    images: [img("i6", "Field watch with cream dial", "#b9ab93"), img("i6b", "Watch case back", "#a2937a")],
    variants: [
      { id: "v8", options: { Strap: "Olive canvas" }, pricePaise: 849900, availability: "in_stock" },
      { id: "v9", options: { Strap: "Tan leather" }, pricePaise: 899900, availability: "in_stock" },
    ],
    attributes: [{ name: "Case", value: "38 mm stainless steel" }, { name: "Movement", value: "Quartz" }, { name: "Water resistance", value: "50 m" }],
  }),
  p({
    id: "p7", name: "Ash-Glaze Bud Vase", slug: "ash-glaze-bud-vase", primaryCategoryId: "ceramics",
    shortDescription: "Thrown by hand in Khurja. No two alike.",
    pricePaise: 129900, isFeatured: true,
    images: [img("i7", "Grey ash-glaze ceramic vase", "#a9a399"), img("i7b", "Vase glaze detail", "#8f897f")],
    attributes: [{ name: "Height", value: "14 cm" }, { name: "Finish", value: "Ash glaze, food-safe" }],
  }),
  p({
    id: "p8", name: "Stoneware Serving Bowl", slug: "stoneware-serving-bowl", primaryCategoryId: "ceramics",
    pricePaise: 189900, availability: "coming_soon",
    images: [img("i8", "Matte stoneware bowl", "#c4b7a3")],
  }),
  p({
    id: "p9", name: "Handloom Throw", slug: "handloom-throw", primaryCategoryId: "textiles",
    shortDescription: "Woven in Panipat from undyed cotton.",
    pricePaise: 249900, categoryIds: ["textiles"],
    images: [img("i9", "Folded handloom cotton throw", "#d6ccbb")],
    attributes: [{ name: "Size", value: "130 × 180 cm" }],
  }),
  p({
    id: "p10", name: "Linen Cushion Cover", slug: "linen-cushion-cover", primaryCategoryId: "textiles",
    priceMode: "hidden",
    images: [img("i10", "Washed linen cushion", "#b8ad9a")],
    variants: [
      { id: "v10", options: { Colour: "Clay" }, pricePaise: null, availability: "in_stock" },
      { id: "v11", options: { Colour: "Stone" }, pricePaise: null, availability: "in_stock" },
    ],
  }),
  p({
    id: "p11", name: "Walnut Desk Speaker", slug: "walnut-desk-speaker", primaryCategoryId: "gadgets",
    shortDescription: "Warm sound in a solid walnut cabinet.",
    pricePaise: 599900, isFeatured: true,
    images: [img("i11", "Walnut wood bluetooth speaker", "#7a5f48")],
    attributes: [{ name: "Connectivity", value: "Bluetooth 5.3, USB-C" }, { name: "Battery", value: "12 hours" }],
  }),
  p({
    id: "p12", name: "Aluminium Laptop Stand", slug: "aluminium-laptop-stand", primaryCategoryId: "gadgets",
    pricePaise: 219900,
    images: [img("i12", "Brushed aluminium laptop stand", "#bdbab3")],
  }),
];

// Products may live in more than one category (spec D5).
products.find((x) => x.id === "p2")!.categoryIds.push("suits");

const edits: Edit[] = [
  { id: "e1", name: "The Wedding Season Edit", slug: "wedding-season",
    description: "Fabrics, trims and finishing touches for the months of celebration.",
    productIds: ["p1", "p2", "p3", "p4"] },
  { id: "e2", name: "Slow Rooms", slug: "slow-rooms",
    description: "Pieces that make a room quieter.", productIds: ["p7", "p9", "p10", "p8"] },
];

export const demoCatalog: CatalogSource = {
  listCategories: async () => categories,
  listProducts: async () => products,
  listEdits: async () => edits,
};
