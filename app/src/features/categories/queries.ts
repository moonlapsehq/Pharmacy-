import 'server-only';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import { cache } from 'react';
import { db, t } from '@/db';

const c = t.categoriesInJaimini;
const sc = t.subcategoriesInJaimini;

// Outer-row reference inside a subquery: see the note in features/products/queries.ts.
const CATEGORY_ID = sql.raw('"jaimini"."categories"."id"');
const SUBCATEGORY_ID = sql.raw('"jaimini"."subcategories"."id"');

const columns = {
  id: c.id,
  slug: c.slug,
  name: c.name,
  nameNe: c.nameNe,
  description: c.description,
  imagePath: c.imagePath,
  isActive: c.isActive,
  sort: c.sort,
  memberDiscountPct: c.memberDiscountPct,
  products: sql<number>`(select count(*)::int from jaimini.products x where x.category_id = ${CATEGORY_ID} and x.archived_at is null)`,
};

/** Every category with its subcategories, in website order. */
export async function listCategories() {
  const [cats, subs] = await Promise.all([
    db.select(columns).from(c).orderBy(asc(c.sort), asc(c.name)),
    db.select({ id: sc.id, categoryId: sc.categoryId, name: sc.name }).from(sc).orderBy(asc(sc.sort), asc(sc.name)),
  ]);
  return cats.map((cat) => ({ ...cat, subcategories: subs.filter((s) => s.categoryId === cat.id) }));
}
export type CategoryWithSubs = Awaited<ReturnType<typeof listCategories>>[number];

export const CATEGORY_PAGE = 25;

/** One page of the category list, optionally searched by name (English or Nepali). */
export async function pageCategories({ q, page }: { q?: string; page: number }) {
  const where = q ? sql`(${c.name} ilike ${`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`} or ${c.nameNe} ilike ${`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`})` : undefined;
  const [cats, [{ total }]] = await Promise.all([
    db.select(columns).from(c).where(where).orderBy(asc(c.sort), asc(c.name)).limit(CATEGORY_PAGE).offset((page - 1) * CATEGORY_PAGE),
    db.select({ total: sql<number>`count(*)::int` }).from(c).where(where),
  ]);
  const subs = cats.length ? await db.select({ id: sc.id, categoryId: sc.categoryId, name: sc.name }).from(sc).where(inArray(sc.categoryId, cats.map((x) => x.id))).orderBy(asc(sc.sort), asc(sc.name)) : [];
  return { rows: cats.map((cat) => ({ ...cat, subcategories: subs.filter((s) => s.categoryId === cat.id) })), total, pages: Math.max(1, Math.ceil(total / CATEGORY_PAGE)) };
}

/** Category choices for product forms and filters. */
export async function categoryOptions() {
  return (await listCategories()).map(({ id, name, memberDiscountPct, subcategories }) => ({ id, name, memberDiscountPct, subcategories: subcategories.map(({ id, name }) => ({ id, name })) }));
}
export type CategoryOption = Awaited<ReturnType<typeof categoryOptions>>[number];

export const getCategory = cache(async (id: string) => {
  const [cat] = await db.select(columns).from(c).where(eq(c.id, id));
  if (!cat) return null;
  const subcategories = await db
    .select({ id: sc.id, name: sc.name, products: sql<number>`(select count(*)::int from jaimini.products x where x.subcategory_id = ${SUBCATEGORY_ID} and x.archived_at is null)` })
    .from(sc)
    .where(eq(sc.categoryId, id))
    .orderBy(asc(sc.sort), asc(sc.name));
  return { ...cat, subcategories };
});
