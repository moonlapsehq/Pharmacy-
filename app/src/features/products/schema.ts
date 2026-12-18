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
    shortDesc: text(300),
    usage: text(1000),
    storage: text(500),
    complianceNote: text(500),
    published: z.boolean(),
    featured: z.boolean(),
    bestseller: z.boolean(),
    newArrival: z.boolean(),
    specialOffer: z.boolean(),
    rxRequired: z.boolean(),
    discountEligible: z.boolean(),
  })
  .refine((p) => p.mrp === null || p.price === null || Number(p.mrp) >= Number(p.price), { message: 'MRP must be the same as or higher than the selling price.', path: ['mrp'] });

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
};

export const EMPTY_PRODUCT: ProductFormValues = {
  sku: '', name: '', brand: '', categoryId: '', subcategoryId: null, pack: '', price: '', mrp: '',
  shortDesc: '', usage: '', storage: '', complianceNote: '',
  published: false, featured: false, bestseller: false, newArrival: false, specialOffer: false, rxRequired: false, discountEligible: true,
};

type Nullable<T> = { [K in keyof T]: T[K] extends string ? string | null : T[K] };
export function toFormValues(p: Nullable<Omit<ProductFormValues, 'subcategoryId'>> & { subcategoryId: string | null }): ProductFormValues {
  const s = (v: string | null) => v ?? '';
  return {
    ...p,
    sku: s(p.sku), name: s(p.name), brand: s(p.brand), categoryId: s(p.categoryId), pack: s(p.pack), price: s(p.price), mrp: s(p.mrp),
    shortDesc: s(p.shortDesc), usage: s(p.usage), storage: s(p.storage), complianceNote: s(p.complianceNote),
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

export const ProductListQuery = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  category: z.uuid().optional().catch(undefined),
  status: z.enum(PRODUCT_STATUSES.map((s) => s.value) as [ProductStatus, ...ProductStatus[]]).catch('all'),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});
export type ProductListQuery = z.output<typeof ProductListQuery>;

/** The list URL for a set of filters (default values are left out). */
export function productListHref(f: Partial<ProductListQuery>) {
  const u = new URLSearchParams();
  if (f.q) u.set('q', f.q);
  if (f.category) u.set('category', f.category);
  if (f.status && f.status !== 'all') u.set('status', f.status);
  if (f.page && f.page > 1) u.set('page', String(f.page));
  return `/products${u.size ? `?${u}` : ''}`;
}
