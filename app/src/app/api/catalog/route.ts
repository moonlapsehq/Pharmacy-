import { and, asc, desc, eq, inArray, isNull, lte } from 'drizzle-orm';
import { db, t } from '@/db';
import { env } from '@/lib/env';
import { bearerOk } from '@/lib/bearer';
import { productImageUrl } from '@/features/products/photos';
import { bannerSlides } from '@/features/banner/queries';
import { websiteCoupons } from '@/features/coupons/queries';
import { getDiscountRules } from '@/features/discounts/queries';
import { wheelPrizes } from '@/features/lucky-draw/prizes';
import { luckyDrawEnabled, luckyDrawPrizes } from '@/features/lucky-draw/queries';
import { memberDiscountPct } from '@/features/discounts/rules';

// GET /api/catalog: what the website shows, for the website's build only (Bearer CATALOG_TOKEN).
// Only published, non-archived products in visible categories, and only the fields the shop needs.
export const dynamic = 'force-dynamic';

const num = (v: string | null) => (v === null ? null : Number(v));

export async function GET(req: Request) {
  if (!env.CATALOG_TOKEN) return Response.json({ error: 'catalog feed is not configured' }, { status: 503 });
  if (!bearerOk(req, env.CATALOG_TOKEN)) return Response.json({ error: 'unauthorized' }, { status: 401, headers: { 'www-authenticate': 'Bearer' } });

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
  const b = t.blogPostsInJaimini;
  // Live posts only: published and their time has come (a scheduled post waits for a later build).
  const posts = await db
    .select()
    .from(b)
    .where(and(eq(b.status, 'published'), lte(b.publishAt, new Date())))
    .orderBy(desc(b.publishAt));
  const rules = await getDiscountRules();
  const catPct = new Map(cats.map((x) => [x.id, x.memberDiscountPct]));
  const slugOf = new Map(cats.map((x) => [x.id, x.slug]));
  const subName = new Map(subs.map((s) => [s.id, s.name]));
  const skuOf = new Map(rows.map((r) => [r.id, r.sku]));

  const banner = await bannerSlides();

  const body = {
    generatedAt: new Date().toISOString(),
    // The standard rate (for the website's wording); each product carries the rate that applies to it.
    memberDiscount: { standardPct: rules.standardPct, onRx: rules.onRx },
    // Shows the website's Lucky Draw links; the spin API checks the live setting itself.
    luckyDraw: await luckyDrawEnabled(),
    // The wheel drawn into the pages (no chances). The spin page reloads it from the spin API.
    luckyDrawPrizes: wheelPrizes(await luckyDrawPrizes()),
    // Only coupons set to "show on website": a private code never leaves the dashboard.
    coupons: await websiteCoupons(),
    categories: cats.map((x) => ({
      slug: x.slug,
      name: x.name,
      nameNe: x.nameNe,
      shortDesc: x.description,
      image: x.imagePath ? { small: productImageUrl(env.SUPABASE_URL, x.imagePath, 600), large: productImageUrl(env.SUPABASE_URL, x.imagePath, 1200) } : null,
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
      outOfStock: r.outOfStock,
      discountEligible: r.discountEligible,
      memberDiscountPct: memberDiscountPct(r, catPct.get(r.categoryId) ?? null, rules),
      shortDesc: r.shortDesc,
      usage: r.usage,
      storage: r.storage,
      complianceNote: r.complianceNote,
      sizes: r.sizes,
      updatedAt: r.updatedAt?.toISOString() ?? null,
      images: images
        .filter((i) => i.productId === r.id)
        .map((i) => ({ small: productImageUrl(env.SUPABASE_URL, i.path, 600), large: productImageUrl(env.SUPABASE_URL, i.path, 1200), width: i.width, height: i.height })),
    })),
    // The body is the editor's JSON (checked on every save); the website renders it with its own allowlist.
    // Home banner screens with the pharmacy's own photo; the website keeps its design for the rest.
    banner: banner
      .filter((x) => x.wide && x.alt.trim())
      .map((x) => ({ slot: x.slot, alt: x.alt, link: x.link, wide: x.wide, phone: x.phone && { src: x.phone.src, width: x.phone.width, height: x.phone.height } })),
    // Staff names are not sent: only a reviewing pharmacist's name, which the post shows on purpose.
    posts: posts.map((x) => ({
      slug: x.slug,
      title: x.title,
      excerpt: x.excerpt,
      labels: x.labels,
      body: x.body,
      cover: x.coverPath ? { small: productImageUrl(env.SUPABASE_URL, x.coverPath, 600), large: productImageUrl(env.SUPABASE_URL, x.coverPath, 1200), alt: x.coverAlt } : null,
      reviewerName: x.reviewerName,
      // The product the post is about, only while that product is on the website.
      productSku: (x.productId && skuOf.get(x.productId)) || null,
      publishedAt: x.publishAt!.toISOString(),
      updatedAt: x.updatedAt.toISOString(),
    })),
  };
  return Response.json(body, { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
