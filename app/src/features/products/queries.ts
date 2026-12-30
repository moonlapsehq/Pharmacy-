import 'server-only';
import { and, asc, count, desc, eq, gte, isNotNull, isNull, lte, sql, type SQL } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { z } from 'zod';
import { db, t } from '@/db';
import type { ProductListQuery } from './schema';

const p = t.productsInJaimini;
const c = t.categoriesInJaimini;
const img = t.productImagesInJaimini;

// Outer-row references inside subqueries must name the table in full: in a one-table query Drizzle
// writes a column as a bare "id", which the subquery would read as its OWN id column.
const PRODUCT_ID = sql.raw('"jaimini"."products"."id"');

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

const sc = t.subcategoriesInJaimini;

// Same expression as the trigram index products_search_trgm (migration 0008), so "contains" search uses it.
const SEARCH_TEXT = sql`(${p.name} || ' ' || ${p.sku} || ' ' || coalesce(${p.brand}, ''))`;

const MARK: Record<NonNullable<ProductListQuery['flag']>, SQL> = {
  'out-of-stock': eq(p.outOfStock, true),
  featured: eq(p.featured, true),
  offer: eq(p.specialOffer, true),
  bestseller: eq(p.bestseller, true),
  new: eq(p.newArrival, true),
  rx: eq(p.rxRequired, true),
  'custom-discount': and(eq(p.discountEligible, true), isNotNull(p.memberDiscountPct))!,
  'no-discount': eq(p.discountEligible, false),
};

const ORDER: Record<ProductListQuery['sort'], SQL[]> = {
  recent: [desc(p.updatedAt)],
  created: [desc(p.createdAt)],
  name: [asc(sql`lower(${p.name})`)],
  'name-desc': [desc(sql`lower(${p.name})`)],
  price: [sql`${p.price} asc nulls last`],
  'price-desc': [sql`${p.price} desc nulls last`],
};

export async function listProducts(f: ProductListQuery) {
  const where: SQL[] = [];
  if (f.q) where.push(sql`${SEARCH_TEXT} ilike ${`%${escapeLike(f.q)}%`}`);
  if (f.category) where.push(eq(p.categoryId, f.category));
  if (f.sub) where.push(eq(p.subcategoryId, f.sub));
  if (f.min !== undefined) where.push(gte(p.price, String(f.min)));
  if (f.max !== undefined) where.push(lte(p.price, String(f.max)));
  if (f.flag) where.push(MARK[f.flag]);
  where.push(f.status === 'archived' ? isNotNull(p.archivedAt) : isNull(p.archivedAt));
  if (f.status === 'published') where.push(eq(p.published, true));
  if (f.status === 'draft') where.push(eq(p.published, false));
  if (f.status === 'no-price') where.push(isNull(p.price));
  if (f.status === 'no-photo') where.push(sql`not exists (select 1 from jaimini.product_images i where i.product_id = ${PRODUCT_ID})`);

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: p.id,
        sku: p.sku,
        name: p.name,
        brand: p.brand,
        price: p.price,
        mrp: p.mrp,
        published: p.published,
        archivedAt: p.archivedAt,
        outOfStock: p.outOfStock,
        rxRequired: p.rxRequired,
        specialOffer: p.specialOffer,
        featured: p.featured,
        discountEligible: p.discountEligible,
        memberDiscountPct: p.memberDiscountPct,
        category: c.name,
        categoryDiscountPct: c.memberDiscountPct,
        subcategory: sc.name,
        photo: sql<string | null>`(select i.path from jaimini.product_images i where i.product_id = ${PRODUCT_ID} order by i.sort, i.created_at limit 1)`,
        updatedAt: p.updatedAt,
      })
      .from(p)
      .innerJoin(c, eq(c.id, p.categoryId))
      .leftJoin(sc, eq(sc.id, p.subcategoryId))
      .where(and(...where))
      .orderBy(...ORDER[f.sort], asc(p.id)) // id last: a stable order, so no product shows on two pages
      .limit(f.size)
      .offset((f.page - 1) * f.size),
    db.select({ total: count() }).from(p).where(and(...where)),
  ]);
  return { rows, total, pages: Math.max(1, Math.ceil(total / f.size)) };
}

/** One product with its photos. Cached per request: the detail layout and its tabs share it. */
export const getProduct = cache(async (id: string) => {
  const [row] = await db.select().from(p).where(eq(p.id, id));
  if (!row) return null;
  const images = await db.select({ id: img.id, path: img.path, width: img.width, height: img.height }).from(img).where(eq(img.productId, id)).orderBy(asc(img.sort), asc(img.createdAt));
  return { ...row, images };
});

export async function catalogCounts() {
  const [r] = await db
    .select({
      live: sql<number>`count(*) filter (where ${p.published} and ${p.archivedAt} is null)::int`,
      drafts: sql<number>`count(*) filter (where not ${p.published} and ${p.archivedAt} is null)::int`,
      noPrice: sql<number>`count(*) filter (where ${p.price} is null and ${p.archivedAt} is null)::int`,
      noPhoto: sql<number>`count(*) filter (where ${p.archivedAt} is null and not exists (select 1 from jaimini.product_images i where i.product_id = ${PRODUCT_ID}))::int`,
    })
    .from(p);
  return r;
}

/** The product for a detail page, or the 404 page (also for a malformed id). */
export async function productOr404(rawId: string) {
  const id = z.uuid().safeParse(rawId);
  const product = id.success ? await getProduct(id.data) : null;
  if (!product) notFound();
  return product;
}
