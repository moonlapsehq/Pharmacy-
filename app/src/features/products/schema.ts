import { z } from 'zod';

// Product rules, shared by the form (browser), the server actions and the CSV/Excel import.

export function slugify(s: string) {
  return s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Stable, unique web address part for a product: name + SKU (SKUs are unique). */
export const productSlug = (name: string, sku: string) => [slugify(name), slugify(sku)].filter(Boolean).join('-').slice(0, 120);

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .transform((v) => (v === '' ? null : v))
    .nullable();

const money = z
  .union([z.string(), z.number()])
  .nullable()
  .transform((v, ctx) => {
    if (v === null) return null;
    const s = String(v).replace(/rs\.?|npr|,/gi, '').trim();
    if (s === '') return null;
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) {
      ctx.addIssue({ code: 'custom', message: `"${String(v)}" is not a price (use numbers like 700 or 12.50).` });
      return z.NEVER;
    }
    return s;
  });

/** A percentage 0–100 (up to 2 decimals); empty means "not set". */
export const percent = z
  .union([z.string(), z.number()])
  .nullable()
  .optional()
  .transform((v, ctx) => {
    if (v === null || v === undefined) return null;
    const s = String(v).replace('%', '').trim();
    if (s === '') return null;
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(s) || Number(s) > 100) {
      ctx.addIssue({ code: 'custom', message: `"${String(v)}" is not a percentage from 0 to 100.` });
      return z.NEVER;
    }
    return String(Number(s));
  });

/**
 * Sizes the customer picks from (S, M, L, 100 ml ...). A size's price is optional: empty = the
 * selling price. Its MRP (shown crossed out) is optional too and needs the size's own price.
 * Sizes saved before MRPs existed have no mrp: read it as null.
 */
export const MAX_SIZES = 20;
export type ProductSize = { label: string; price: number | null; mrp?: number | null };
const sizeList = z
  .array(
    z.object({
      label: z
        .string()
        .trim()
        .min(1, 'Give every size a name, or remove the empty row.')
        .max(40, 'Keep size names under 40 characters.')
        .regex(/^[^;=]*$/, 'A size name can\'t contain ; or =.'),
      price: money,
      mrp: money.optional(), // missing on sizes saved before MRPs
    })
  )
  .max(MAX_SIZES, `At most ${MAX_SIZES} sizes.`)
  .superRefine((list, ctx) => {
    const seen = new Set<string>();
    for (const s of list) {
      if (seen.has(s.label.toLowerCase())) ctx.addIssue({ code: 'custom', message: `The size "${s.label}" is listed twice.` });
      seen.add(s.label.toLowerCase());
      if (s.mrp != null && s.price === null) ctx.addIssue({ code: 'custom', message: `The size "${s.label}" has a crossed-out price but no price of its own to pay.` });
      else if (s.mrp != null && s.price !== null && Number(s.mrp) < Number(s.price))
        ctx.addIssue({ code: 'custom', message: `The special price of size "${s.label}" must be the same as or lower than its price.` });
    }
  });

/** Excel's sizes column: "S; M; L=450; XL=1050/1100" (=selling price, /MRP after it). */
export const sizesToCell = (list: ProductSize[]) =>
  list.map((s) => (s.price === null ? s.label : `${s.label}=${Number(s.price)}${s.mrp == null ? '' : `/${Number(s.mrp)}`}`)).join('; ');
export const sizesFromCell = (cell: string): { label: string; price: string | number | null; mrp?: string | number | null }[] =>
  cell
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const at = part.indexOf('=');
      if (at < 0) return { label: part, price: null, mrp: null };
      const [price, mrp = null] = part.slice(at + 1).split('/');
      return { label: part.slice(0, at), price, mrp };
    });

export const FLAGS = ['published', 'featured', 'bestseller', 'new_arrival', 'special_offer', 'rx_required', 'discount_eligible', 'out_of_stock'] as const;
export type Flag = (typeof FLAGS)[number];
export const FLAG_LABEL: Record<Flag, string> = {
  published: 'Show on website',
  featured: 'Featured',
  bestseller: 'Best seller',
  new_arrival: 'New arrival',
  special_offer: 'On offer',
  rx_required: 'Needs prescription',
  discount_eligible: 'Member discount applies',
  out_of_stock: 'Out of stock',
};

export const ProductInput = z
  .object({
    sku: z.string().trim().regex(/^[A-Za-z0-9._-]{1,40}$/, 'SKU: 1–40 letters, numbers, dots, dashes or underscores.'),
    name: z.string().trim().min(1, 'Enter the product name.').max(160),
    brand: text(80),
    categoryId: z.uuid('Choose a category.'),
    subcategoryId: z.uuid().nullable(),
    pack: text(80),
    price: money,
    mrp: money,
    // No visible limit: only a safety cap against a broken paste. The website shows the first lines with "Read more".
    shortDesc: text(20000),
    usage: text(20000),
    storage: text(500),
    complianceNote: text(500),
    published: z.boolean(),
    featured: z.boolean(),
    bestseller: z.boolean(),
    newArrival: z.boolean(),
    specialOffer: z.boolean(),
    rxRequired: z.boolean(),
    discountEligible: z.boolean(),
    outOfStock: z.boolean().default(false),
    memberDiscountPct: percent,
    sizes: sizeList.default([]),
  })
  .refine((p) => p.mrp === null || p.price === null || Number(p.mrp) >= Number(p.price), { message: 'MRP must be the same as or higher than the selling price.', path: ['mrp'] })
  // "No member discount" wins: a custom % left behind would only confuse.
  .transform((p) => (p.discountEligible ? p : { ...p, memberDiscountPct: null }));

export type ProductInput = z.input<typeof ProductInput>;
export type ProductData = z.output<typeof ProductInput>;

/** The database values for a checked product: the web address comes from name + SKU. */
export const productValues = (v: ProductData) => ({
  ...v,
  slug: productSlug(v.name, v.sku),
  sizes: v.sizes.map((s): ProductSize => ({ label: s.label, price: s.price === null ? null : Number(s.price), mrp: s.mrp == null ? null : Number(s.mrp) })),
});

/** The product form works with strings ('' for empty); the server turns them into nulls. */
export type ProductFormValues = {
  sku: string;
  name: string;
  brand: string;
  categoryId: string;
  subcategoryId: string | null;
  pack: string;
  price: string;
  mrp: string;
  shortDesc: string;
  usage: string;
  storage: string;
  complianceNote: string;
  published: boolean;
  featured: boolean;
  bestseller: boolean;
  newArrival: boolean;
  specialOffer: boolean;
  rxRequired: boolean;
  discountEligible: boolean;
  outOfStock: boolean;
  /** '' = the standard (or category) rate. */
  memberDiscountPct: string;
  /**
   * The client's words: price = what the size normally costs ('' = the product's selling price);
   * special = optional lower price customers pay, with price then shown crossed out. Empty list = no sizes.
   */
  sizes: { label: string; price: string; special: string }[];
};

export const EMPTY_PRODUCT: ProductFormValues = {
  sku: '', name: '', brand: '', categoryId: '', subcategoryId: null, pack: '', price: '', mrp: '',
  shortDesc: '', usage: '', storage: '', complianceNote: '',
  published: false, featured: false, bestseller: false, newArrival: false, specialOffer: false, rxRequired: false, discountEligible: true, outOfStock: false, memberDiscountPct: '', sizes: [],
};

type Nullable<T> = { [K in keyof T]: T[K] extends string ? string | null : T[K] };
export function toFormValues(p: Nullable<Omit<ProductFormValues, 'subcategoryId' | 'sizes'>> & { subcategoryId: string | null; sizes: ProductSize[] }): ProductFormValues {
  const s = (v: string | null) => v ?? '';
  return {
    ...p,
    sku: s(p.sku), name: s(p.name), brand: s(p.brand), categoryId: s(p.categoryId), pack: s(p.pack), price: s(p.price), mrp: s(p.mrp),
    shortDesc: s(p.shortDesc), usage: s(p.usage), storage: s(p.storage), complianceNote: s(p.complianceNote),
    memberDiscountPct: p.memberDiscountPct === null ? '' : String(Number(p.memberDiscountPct)),
    sizes: p.sizes.map(sizeToForm),
  };
}

/** A stored size in the form's words: with an MRP, the MRP is the Price and the selling price the Special price. */
export const sizeToForm = (s: ProductSize): ProductFormValues['sizes'][number] =>
  s.mrp != null
    ? { label: s.label, price: String(s.mrp), special: s.price === null ? '' : String(s.price) }
    : { label: s.label, price: s.price === null ? '' : String(s.price), special: '' };
/** And back: a Special price is what the customer pays, the Price then shows crossed out (as the size's MRP). */
export const sizeFromForm = (s: ProductFormValues['sizes'][number]) =>
  s.special.trim() ? { label: s.label, price: s.special, mrp: s.price.trim() || null } : { label: s.label, price: s.price.trim() || null, mrp: null };

// --- The product list's filters (from the URL) ---

export const PRODUCT_STATUSES = [
  { value: 'all', label: 'All (not archived)' },
  { value: 'published', label: 'On the website' },
  { value: 'draft', label: 'Hidden (drafts)' },
  { value: 'no-price', label: 'No price' },
  { value: 'no-photo', label: 'No photo' },
  { value: 'archived', label: 'Archived' },
] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number]['value'];

export const PRODUCT_MARKS = [
  { value: 'out-of-stock', label: 'Out of stock' },
  { value: 'featured', label: 'Featured' },
  { value: 'offer', label: 'On offer' },
  { value: 'bestseller', label: 'Best seller' },
  { value: 'new', label: 'New arrival' },
  { value: 'rx', label: 'Needs prescription' },
  { value: 'custom-discount', label: 'Own member discount' },
  { value: 'no-discount', label: 'No member discount' },
] as const;
export type ProductMark = (typeof PRODUCT_MARKS)[number]['value'];

export const PRODUCT_SORTS = [
  { value: 'recent', label: 'Recently changed' },
  { value: 'created', label: 'Newest added' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'name-desc', label: 'Name Z–A' },
  { value: 'price', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number]['value'];
export const PAGE_SIZES = [25, 50, 100] as const;

const rupees = z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().min(0).max(9_999_999).optional()).catch(undefined);

export const ProductListQuery = z
  .object({
    q: z.string().trim().max(100).optional().catch(undefined),
    category: z.uuid().optional().catch(undefined),
    sub: z.uuid().optional().catch(undefined),
    min: rupees,
    max: rupees,
    flag: z.enum(PRODUCT_MARKS.map((m) => m.value) as [ProductMark, ...ProductMark[]]).optional().catch(undefined),
    status: z.enum(PRODUCT_STATUSES.map((s) => s.value) as [ProductStatus, ...ProductStatus[]]).catch('all'),
    sort: z.enum(PRODUCT_SORTS.map((s) => s.value) as [ProductSort, ...ProductSort[]]).catch('recent'),
    size: z.coerce.number().pipe(z.union(PAGE_SIZES.map((n) => z.literal(n)) as [z.ZodLiteral<25>, z.ZodLiteral<50>, z.ZodLiteral<100>])).catch(50),
    page: z.coerce.number().int().min(1).max(1_000_000).catch(1),
  })
  .transform((f) => (f.min !== undefined && f.max !== undefined && f.min > f.max ? { ...f, min: f.max, max: f.min } : f));
export type ProductListQuery = z.output<typeof ProductListQuery>;

/** The list URL for a set of filters (default values are left out). */
export function productListHref(f: Partial<ProductListQuery>) {
  const u = new URLSearchParams();
  if (f.q) u.set('q', f.q);
  if (f.category) u.set('category', f.category);
  if (f.sub) u.set('sub', f.sub);
  if (f.min !== undefined) u.set('min', String(f.min));
  if (f.max !== undefined) u.set('max', String(f.max));
  if (f.flag) u.set('flag', f.flag);
  if (f.status && f.status !== 'all') u.set('status', f.status);
  if (f.sort && f.sort !== 'recent') u.set('sort', f.sort);
  if (f.size && f.size !== 50) u.set('size', String(f.size));
  if (f.page && f.page > 1) u.set('page', String(f.page));
  return `/products${u.size ? `?${u}` : ''}`;
}
