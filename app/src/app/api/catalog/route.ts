import { timingSafeEqual } from 'node:crypto';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { db, t } from '@/db';
import { env } from '@/lib/env';
import { productImageUrl } from '@/features/products/photos';

// GET /api/catalog: what the website shows, for the website's build only (Bearer CATALOG_TOKEN).
// Only published, non-archived products in visible categories, and only the fields the shop needs.
export const dynamic = 'force-dynamic';

function authorized(req: Request) {
  const want = env.CATALOG_TOKEN;
  const got = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  if (!want || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

const num = (v: string | null) => (v === null ? null : Number(v));

export async function GET(req: Request) {
  if (!env.CATALOG_TOKEN) return Response.json({ error: 'catalog feed is not configured' }, { status: 503 });
  if (!authorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401, headers: { 'www-authenticate': 'Bearer' } });

  const c = t.categoriesInJaimini;
  const sc = t.subcategoriesInJaimini;
  const p = t.productsInJaimini;
  const img = t.productImagesInJaimini;

  const cats = await db.select().from(c).where(eq(c.isActive, true)).orderBy(asc(c.sort), asc(c.name));
  const subs = await db.select({ id: sc.id, categoryId: sc.categoryId, name: sc.name }).from(sc).orderBy(asc(sc.sort), asc(sc.name));
  const catIds = cats.map((x) => x.id);
  const rows = catIds.length
    ? await db
        .select()
        .from(p)
        .where(and(eq(p.published, true), isNull(p.archivedAt), inArray(p.categoryId, catIds)))
        .orderBy(asc(p.name))
    : [];
  const images = rows.length
    ? await db
        .select({ productId: img.productId, path: img.path, width: img.width, height: img.height })
        .from(img)
        .where(
          inArray(
            img.productId,
            rows.map((r) => r.id)
          )
        )
        .orderBy(asc(img.sort), asc(img.createdAt))
    : [];
  const slugOf = new Map(cats.map((x) => [x.id, x.slug]));
  const subName = new Map(subs.map((s) => [s.id, s.name]));

  const body = {
    generatedAt: new Date().toISOString(),
    categories: cats.map((x) => ({
      slug: x.slug,
      name: x.name,
      nameNe: x.nameNe,
      shortDesc: x.description,
      subcategories: subs.filter((s) => s.categoryId === x.id).map((s) => s.name),
    })),
    products: rows.map((r) => ({
      sku: r.sku,
      name: r.name,
      brand: r.brand,
      category: slugOf.get(r.categoryId)!,
      subcategory: r.subcategoryId ? (subName.get(r.subcategoryId) ?? null) : null,
      pack: r.pack,
      price: num(r.price),
      mrp: num(r.mrp),
      featured: r.featured,
      bestseller: r.bestseller,
      newArrival: r.newArrival,
      specialOffer: r.specialOffer,
      rxRequired: r.rxRequired,
      discountEligible: r.discountEligible,
      shortDesc: r.shortDesc,
      usage: r.usage,
      storage: r.storage,
      complianceNote: r.complianceNote,
      images: images
        .filter((i) => i.productId === r.id)
        .map((i) => ({ small: productImageUrl(env.SUPABASE_URL, i.path, 600), large: productImageUrl(env.SUPABASE_URL, i.path, 1200), width: i.width, height: i.height })),
    })),
  };
  return Response.json(body, { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
