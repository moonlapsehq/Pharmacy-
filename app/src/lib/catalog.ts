import { z } from 'zod';

// Shared by the product form, the server actions and the CSV/Excel import.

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
