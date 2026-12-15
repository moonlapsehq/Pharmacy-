'use server';
import { inArray, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { db, t, withActor } from '@/db';
import { productSlug, ProductInput } from '@/lib/catalog';
import { requireStaff } from '@/lib/dal';
import { isFlag, parseFlag, readProductSheet, SheetError, type Column } from '@/lib/product-sheet';

type RowError = { line: number; message: string };
export type ImportResult =
  | { ok: false; error: string }
  | { ok: true; applied: boolean; creates: number; updates: number; errors: RowError[]; ignoredColumns: string[] };

const FLAG_KEY = { published: 'published', featured: 'featured', bestseller: 'bestseller', new_arrival: 'newArrival', special_offer: 'specialOffer', rx_required: 'rxRequired', discount_eligible: 'discountEligible' } as const;
const TEXT_KEY = { brand: 'brand', pack: 'pack', short_desc: 'shortDesc', usage: 'usage', storage: 'storage', compliance_note: 'complianceNote' } as const;

/** apply = false: only check and report. apply = true: check again, then save everything in one transaction. */
export async function importProducts(form: FormData, apply: boolean): Promise<ImportResult> {
  const me = await requireStaff('products.import');
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: 'Choose a file.' };

  let sheet;
  try {
    sheet = await readProductSheet(file);
  } catch (e) {
    if (e instanceof SheetError) return { ok: false, error: e.message };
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
  const good: { values: ReturnType<typeof ProductInput.parse>; isNew: boolean }[] = [];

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
    };
    const parsed = ProductInput.safeParse(input);
    if (!parsed.success) {
      errors.push({ line, message: parsed.error.issues.map((i) => i.message).join(' ') });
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
      const chunk = good.slice(i, i + 500).map(({ values: v }) => ({
        sku: v.sku, slug: productSlug(v.name, v.sku), name: v.name, brand: v.brand, categoryId: v.categoryId, subcategoryId: v.subcategoryId,
        pack: v.pack, price: v.price, mrp: v.mrp, shortDesc: v.shortDesc, usage: v.usage, storage: v.storage, complianceNote: v.complianceNote,
        published: v.published, featured: v.featured, bestseller: v.bestseller, newArrival: v.newArrival, specialOffer: v.specialOffer,
        rxRequired: v.rxRequired, discountEligible: v.discountEligible,
      }));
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
            specialOffer: ex('special_offer'), rxRequired: ex('rx_required'), discountEligible: ex('discount_eligible'),
          },
        });
    }
  });
  revalidatePath('/products');
  return { ...result, applied: true };
}
