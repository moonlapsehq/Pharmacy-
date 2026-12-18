import 'server-only';
import { and, asc, count, desc, eq, ilike, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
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

export const PAGE_SIZE = 50;

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

export async function listProducts(f: ProductListQuery) {
  const where: SQL[] = [];
  if (f.q) {
    const like = `%${escapeLike(f.q)}%`;
    where.push(or(ilike(p.name, like), ilike(p.sku, like), ilike(p.brand, like))!);
  }
  if (f.category) where.push(eq(p.categoryId, f.category));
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
        rxRequired: p.rxRequired,
        specialOffer: p.specialOffer,
        category: c.name,
        photo: sql<string | null>`(select i.path from jaimini.product_images i where i.product_id = ${PRODUCT_ID} order by i.sort, i.created_at limit 1)`,
        updatedAt: p.updatedAt,
      })
      .from(p)
      .innerJoin(c, eq(c.id, p.categoryId))
      .where(and(...where))
      .orderBy(desc(p.updatedAt))
      .limit(PAGE_SIZE)
      .offset((f.page - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(p).where(and(...where)),
  ]);
  return { rows, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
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
