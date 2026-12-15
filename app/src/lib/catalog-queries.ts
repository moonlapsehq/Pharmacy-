import 'server-only';
import { and, asc, count, desc, eq, ilike, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { db, t } from '@/db';

const p = t.productsInJaimini;
const c = t.categoriesInJaimini;
const sc = t.subcategoriesInJaimini;
const img = t.productImagesInJaimini;

// Outer-row references inside subqueries must name the table in full: in a one-table query Drizzle
// writes a column as a bare "id", which the subquery would read as its OWN id column.
const CATEGORY_ID = sql.raw('"jaimini"."categories"."id"');
const PRODUCT_ID = sql.raw('"jaimini"."products"."id"');

export async function listCategories() {
  const cats = await db
    .select({
      id: c.id,
      slug: c.slug,
      name: c.name,
      nameNe: c.nameNe,
      description: c.description,
      isActive: c.isActive,
      sort: c.sort,
      products: sql<number>`(select count(*)::int from jaimini.products x where x.category_id = ${CATEGORY_ID} and x.archived_at is null)`,
    })
    .from(c)
    .orderBy(asc(c.sort), asc(c.name));
  const subs = await db.select({ id: sc.id, categoryId: sc.categoryId, name: sc.name, sort: sc.sort }).from(sc).orderBy(asc(sc.sort), asc(sc.name));
  return cats.map((cat) => ({ ...cat, subcategories: subs.filter((s) => s.categoryId === cat.id) }));
}

export type ProductStatus = 'all' | 'published' | 'draft' | 'archived' | 'no-price' | 'no-photo';
export const PAGE_SIZE = 50;

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

export async function listProducts(f: { q?: string; categoryId?: string; status: ProductStatus; page: number }) {
  const where: SQL[] = [];
  if (f.q) {
    const like = `%${escapeLike(f.q)}%`;
    where.push(or(ilike(p.name, like), ilike(p.sku, like), ilike(p.brand, like))!);
  }
  if (f.categoryId) where.push(eq(p.categoryId, f.categoryId));
  if (f.status === 'archived') where.push(isNotNull(p.archivedAt));
  else where.push(isNull(p.archivedAt));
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
  return { rows, total };
}

export async function getProduct(id: string) {
  const [row] = await db.select().from(p).where(eq(p.id, id));
  if (!row) return null;
  const images = await db.select({ id: img.id, path: img.path, width: img.width, height: img.height }).from(img).where(eq(img.productId, id)).orderBy(asc(img.sort), asc(img.createdAt));
  return { ...row, images };
}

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
