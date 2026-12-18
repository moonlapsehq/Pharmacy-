import 'server-only';
import { asc, eq, sql } from 'drizzle-orm';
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
  isActive: c.isActive,
  sort: c.sort,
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

/** Category choices for product forms and filters. */
export async function categoryOptions() {
  return (await listCategories()).map(({ id, name, subcategories }) => ({ id, name, subcategories: subcategories.map(({ id, name }) => ({ id, name })) }));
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
