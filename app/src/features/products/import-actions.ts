'use server';
import { inArray, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { db, t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { fail } from '@/lib/action';
import { descPhotoProblem } from './desc-photos';
import { ProductInput, productValues, sizesFromCell, type ProductData } from './schema';
import { isFlag, parseFlag, readProductSheet, SheetError, type Column } from './sheet';

type RowError = { line: number; message: string };
export type ImportResult =
  | { ok: false; error: string }
  | { ok: true; applied: boolean; creates: number; updates: number; errors: RowError[]; ignoredColumns: string[] };

const FLAG_KEY = { published: 'published', featured: 'featured', bestseller: 'bestseller', new_arrival: 'newArrival', special_offer: 'specialOffer', rx_required: 'rxRequired', discount_eligible: 'discountEligible', out_of_stock: 'outOfStock' } as const;
const TEXT_KEY = { brand: 'brand', pack: 'pack', short_desc: 'shortDesc', usage: 'usage', storage: 'storage', compliance_note: 'complianceNote' } as const;

/** apply = false: only check and report. apply = true: check again, then save everything in one transaction. */
export async function importProducts(form: FormData, apply: boolean): Promise<ImportResult> {
  const me = await requireStaff('products.import');
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return fail('Choose a file.');

  let sheet;
  try {
    sheet = await readProductSheet(file);
  } catch (e) {
    if (e instanceof SheetError) return fail(e.message);
    throw e;
  }
  const has = (c: Column) => sheet.columns.includes(c);

  const cats = await db.select({ id: t.categoriesInJaimini.id, slug: t.categoriesInJaimini.slug, name: t.categoriesInJaimini.name }).from(t.categoriesInJaimini);
  const subs = await db.select({ id: t.subcategoriesInJaimini.id, categoryId: t.subcategoriesInJaimini.categoryId, name: t.subcategoriesInJaimini.name }).from(t.subcategoriesInJaimini);
  const catBy = new Map(cats.flatMap((c) => [[c.name.toLowerCase(), c.id], [c.slug, c.id]]));
  const skus = sheet.rows.map((r) => r.values.sku ?? '').filter(Boolean);
  const existing = new Map(
    skus.length
      ? (await db.select({ sku: t.productsInJaimini.sku, id: t.productsInJaimini.id, row: t.productsInJaimini }).from(t.productsInJaimini).where(inArray(t.productsInJaimini.sku, skus))).map((r) => [r.sku, r.row])
      : []
  );

  const errors: RowError[] = [];
  const seen = new Set<string>();
  const good: { values: ProductData; isNew: boolean }[] = [];

  for (const { line, values: r } of sheet.rows) {
    const sku = r.sku ?? '';
    if (seen.has(sku)) {
      errors.push({ line, message: `SKU ${sku} appears more than once in the file.` });
      continue;
    }
    seen.add(sku);
    const current = existing.get(sku);
    const categoryId = catBy.get((r.category ?? '').toLowerCase());
    if (!categoryId) {
      errors.push({ line, message: `Unknown category "${r.category ?? ''}". Use one of: ${cats.map((c) => c.name).join(', ')}.` });
      continue;
    }
    let subcategoryId: string | null = has('subcategory') ? null : current?.categoryId === categoryId ? current.subcategoryId : null;
    if (r.subcategory) {
      const sub = subs.find((s) => s.categoryId === categoryId && s.name.toLowerCase() === r.subcategory!.toLowerCase());
      if (!sub) {
        errors.push({ line, message: `Subcategory "${r.subcategory}" is not in ${r.category}. Add it under Categories first, or leave it empty.` });
        continue;
      }
      subcategoryId = sub.id;
    }
    // Columns missing from the file keep the product's current value (or the default for new products).
    const flags: Record<string, boolean> = {};
    let flagError: string | null = null;
    for (const c of sheet.columns.filter(isFlag)) {
      const f = parseFlag(r[c]);
      if (typeof f === 'string') flagError = `${c}: ${f}`;
      else if (f !== undefined) flags[FLAG_KEY[c]] = f;
    }
    if (flagError) {
      errors.push({ line, message: flagError });
      continue;
    }
    const keep = <T,>(col: Column, fromFile: T, fromDb: T, fallback: T) => (has(col) ? fromFile : current ? fromDb : fallback);
    const input = {
      sku,
      name: r.name ?? '',
      categoryId,
      subcategoryId,
      price: keep('price', r.price ?? '', current?.price ?? null, null),
      mrp: keep('mrp', r.mrp ?? '', current?.mrp ?? null, null),
      ...Object.fromEntries(Object.entries(TEXT_KEY).map(([col, key]) => [key, keep(col as Column, r[col as Column] ?? '', current?.[key] ?? '', '')])),
      published: flags.published ?? current?.published ?? false,
      featured: flags.featured ?? current?.featured ?? false,
      bestseller: flags.bestseller ?? current?.bestseller ?? false,
      newArrival: flags.newArrival ?? current?.newArrival ?? false,
      specialOffer: flags.specialOffer ?? current?.specialOffer ?? false,
      rxRequired: flags.rxRequired ?? current?.rxRequired ?? false,
      discountEligible: flags.discountEligible ?? current?.discountEligible ?? true,
      outOfStock: flags.outOfStock ?? current?.outOfStock ?? false,
      // Empty = the standard (or category) rate; a missing column keeps what the product has.
      memberDiscountPct: keep('member_discount_pct', r.member_discount_pct ?? '', current?.memberDiscountPct ?? null, null),
      // "S; M; L=450; XL=1050/1100". A file without the column keeps the product's sizes.
      sizes: keep('sizes', sizesFromCell(r.sizes ?? ''), current?.sizes ?? [], []),
    };
    const parsed = ProductInput.safeParse(input);
    if (!parsed.success) {
      errors.push({ line, message: parsed.error.issues.map((i) => i.message).join(' ') });
      continue;
    }
    // ponytail: a photo line taken out by a file is not deleted from storage (only saves in the dashboard clean up).
    const photoProblem = descPhotoProblem(current?.id ?? null, parsed.data.shortDesc ?? '', parsed.data.usage ?? '');
    if (photoProblem) {
      errors.push({ line, message: photoProblem });
      continue;
    }
    if (current?.archivedAt && parsed.data.published) {
      errors.push({ line, message: `SKU ${sku} is archived. Restore it in the dashboard first.` });
      continue;
    }
    good.push({ values: parsed.data, isNew: !current });
  }

  const creates = good.filter((g) => g.isNew).length;
  const result = { ok: true as const, creates, updates: good.length - creates, errors: errors.slice(0, 200), ignoredColumns: sheet.unknown };
  if (!apply || errors.length) return { ...result, applied: false };

  const p = t.productsInJaimini;
  await withActor(me, async (tx) => {
    for (let i = 0; i < good.length; i += 500) {
      const chunk = good.slice(i, i + 500).map(({ values }) => productValues(values));
      const ex = (c: string) => sql.raw(`excluded.${c}`);
      await tx
        .insert(p)
        .values(chunk)
        .onConflictDoUpdate({
          target: p.sku,
          set: {
            slug: ex('slug'), name: ex('name'), brand: ex('brand'), categoryId: ex('category_id'), subcategoryId: ex('subcategory_id'), pack: ex('pack'),
            price: ex('price'), mrp: ex('mrp'), shortDesc: ex('short_desc'), usage: ex('usage'), storage: ex('storage'), complianceNote: ex('compliance_note'),
            published: ex('published'), featured: ex('featured'), bestseller: ex('bestseller'), newArrival: ex('new_arrival'),
            specialOffer: ex('special_offer'), rxRequired: ex('rx_required'), discountEligible: ex('discount_eligible'), outOfStock: ex('out_of_stock'),
            memberDiscountPct: ex('member_discount_pct'), sizes: ex('sizes'),
          },
        });
    }
  });
  revalidatePath('/products', 'layout');
  return { ...result, applied: true };
}
