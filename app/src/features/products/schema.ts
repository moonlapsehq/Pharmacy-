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

export const FLAGS = ['published', 'featured', 'bestseller', 'new_arrival', 'special_offer', 'rx_required', 'discount_eligible'] as const;
export type Flag = (typeof FLAGS)[number];
export const FLAG_LABEL: Record<Flag, string> = {
  published: 'Show on website',
  featured: 'Featured',
  bestseller: 'Best seller',
  new_arrival: 'New arrival',
  special_offer: 'On offer',
  rx_required: 'Needs prescription',
  discount_eligible: 'Member discount applies',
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
    memberDiscountPct: percent,
  })
  .refine((p) => p.mrp === null || p.price === null || Number(p.mrp) >= Number(p.price), { message: 'MRP must be the same as or higher than the selling price.', path: ['mrp'] })
  // "No member discount" wins: a custom % left behind would only confuse.
  .transform((p) => (p.discountEligible ? p : { ...p, memberDiscountPct: null }));

export type ProductInput = z.input<typeof ProductInput>;
export type ProductData = z.output<typeof ProductInput>;

/** The database values for a checked product: the web address comes from name + SKU. */
export const productValues = (v: ProductData) => ({ ...v, slug: productSlug(v.name, v.sku) });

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
  /** '' = the standard (or category) rate. */
  memberDiscountPct: string;
};

export const EMPTY_PRODUCT: ProductFormValues = {
  sku: '', name: '', brand: '', categoryId: '', subcategoryId: null, pack: '', price: '', mrp: '',
  shortDesc: '', usage: '', storage: '', complianceNote: '',
  published: false, featured: false, bestseller: false, newArrival: false, specialOffer: false, rxRequired: false, discountEligible: true, memberDiscountPct: '',
};

type Nullable<T> = { [K in keyof T]: T[K] extends string ? string | null : T[K] };
export function toFormValues(p: Nullable<Omit<ProductFormValues, 'subcategoryId'>> & { subcategoryId: string | null }): ProductFormValues {
  const s = (v: string | null) => v ?? '';
  return {
    ...p,
    sku: s(p.sku), name: s(p.name), brand: s(p.brand), categoryId: s(p.categoryId), pack: s(p.pack), price: s(p.price), mrp: s(p.mrp),
    shortDesc: s(p.shortDesc), usage: s(p.usage), storage: s(p.storage), complianceNote: s(p.complianceNote),
    memberDiscountPct: p.memberDiscountPct === null ? '' : String(Number(p.memberDiscountPct)),
  };
}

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
