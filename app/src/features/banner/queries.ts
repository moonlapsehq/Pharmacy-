import 'server-only';
import { asc, eq } from 'drizzle-orm';
import { db, t } from '@/db';
import { productImageUrl } from '@/features/products/photos';
import { env } from '@/lib/env';
import { BANNER_SIZES, BANNER_SLOTS, type BannerSlot } from './slides';

const b = t.bannerSlidesInJaimini;
type Row = typeof b.$inferSelect;

export type BannerPhoto = { src: string; src2x: string; width: number; height: number };
export type BannerSlide = { slot: BannerSlot; alt: string; link: string; wide: BannerPhoto | null; phone: BannerPhoto | null; updatedAt: Date };

const photo = (path: string | null, width: number | null, height: number | null, sizes: readonly number[]): BannerPhoto | null =>
  path && width && height ? { src: productImageUrl(env.SUPABASE_URL, path, sizes[0]), src2x: productImageUrl(env.SUPABASE_URL, path, sizes.at(-1)!), width, height } : null;

const toSlide = (r: Row): BannerSlide => ({
  slot: r.slot as BannerSlot,
  alt: r.alt,
  link: r.link,
  wide: photo(r.widePath, r.wideWidth, r.wideHeight, BANNER_SIZES.wide),
  phone: photo(r.phonePath, r.phoneWidth, r.phoneHeight, BANNER_SIZES.phone),
  updatedAt: r.updatedAt,
});

/** Every screen, in the order they slide on the website. */
export async function bannerSlides(): Promise<BannerSlide[]> {
  const rows = await db.select().from(b).orderBy(asc(b.slot));
  return BANNER_SLOTS.map(({ slot }) => rows.find((r) => r.slot === slot)).filter((r): r is Row => !!r).map(toSlide);
}

/** Categories the banner can link to (their shop page). */
export async function bannerLinkCategories() {
  const c = t.categoriesInJaimini;
  return db.select({ slug: c.slug, name: c.name }).from(c).where(eq(c.isActive, true)).orderBy(asc(c.sort), asc(c.name));
}
