// Where the shop's categories and products come from, at build time only.
// CATALOG_URL + CATALOG_TOKEN set (Vercel, or .env locally): the dashboard's published catalog.
// Not set: the sample catalog in data.js (the original preview site).
// The build stops if the dashboard can't be read or has nothing published, so Vercel
// keeps serving the last good site instead of an empty shop.
import { CATEGORIES as SAMPLE_CATEGORIES, PRODUCTS as SAMPLE_PRODUCTS } from './data.js';

const httpsUrl = (v) => (typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/.test(v) ? v : null);
const text = (v) => (typeof v === 'string' && v.trim() ? v : '');
// A member discount % from the dashboard; anything else means "use data.js's rules".
export const pct = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? v : undefined);
const price = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

// Category pictures are site artwork (images/*.webp), kept by slug.
const artFor = (slug) => SAMPLE_CATEGORIES.find((c) => c.slug === slug)?.image ?? null;

function fromSample() {
  return {
    source: 'sample (data.js)',
    CATEGORIES: SAMPLE_CATEGORIES,
    PRODUCTS: SAMPLE_PRODUCTS.map((p) => ({ ...p, img: `/images/${p.image}.webp`, imgLarge: `/images/${p.image}.webp` })),
    POSTS: [], // the sample site has no blog: its link and pages appear only with real posts
  };
}

async function fromDashboard(url, token) {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`catalog: ${url} answered ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data?.categories) || !Array.isArray(data?.products)) throw new Error('catalog: unexpected response');

  const CATEGORIES = data.categories.map((c) => ({
    slug: String(c.slug),
    name: text(c.name),
    nameNe: text(c.nameNe),
    shortDesc: text(c.shortDesc),
    image: artFor(c.slug),
    subcategories: Array.isArray(c.subcategories) ? c.subcategories.map(String) : [],
  }));
  const PRODUCTS = data.products.map((p) => {
    const first = Array.isArray(p.images) ? p.images[0] : null;
    return {
      sku: String(p.sku),
      name: text(p.name),
      brand: text(p.brand),
      category: String(p.category),
      subcategory: text(p.subcategory),
      pack: text(p.pack),
      price: price(p.price),
      mrp: price(p.mrp),
      featured: p.featured === true,
      bestseller: p.bestseller === true,
      newArrival: p.newArrival === true,
      specialOffer: p.specialOffer === true,
      rxRequired: p.rxRequired === true,
      discountEligible: p.discountEligible !== false,
      memberDiscountPct: pct(p.memberDiscountPct),
      shortDesc: text(p.shortDesc),
      usage: text(p.usage),
      storage: text(p.storage),
      complianceNote: text(p.complianceNote),
      img: httpsUrl(first?.small),
      imgLarge: httpsUrl(first?.large),
    };
  });
  // A category added in the dashboard has no artwork: show its first product photo instead.
  for (const c of CATEGORIES) if (!c.image) c.img = PRODUCTS.find((p) => p.category === c.slug && p.img)?.img ?? null;
  if (!PRODUCTS.length) throw new Error('catalog: no published products; not replacing the live site with an empty shop');
  return { source: `dashboard (${data.generatedAt})`, CATEGORIES, PRODUCTS, POSTS: readPosts(data.posts), MEMBER_PCT: pct(data.memberDiscount?.standardPct) };
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/; // also a folder name in dist/: never anything else
const isoDate = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);

/** Live blog posts from the feed, newest first. A post with a bad web address, title or date is skipped. */
export function readPosts(posts) {
  if (!Array.isArray(posts)) return [];
  return posts
    .map((p) => ({
      slug: String(p?.slug ?? ''),
      title: text(p?.title),
      excerpt: text(p?.excerpt),
      labels: Array.isArray(p?.labels) ? p.labels.filter((l) => typeof l === 'string' && l.trim()).slice(0, 10) : [],
      body: p?.body && typeof p.body === 'object' ? p.body : { type: 'doc', content: [] },
      cover: httpsUrl(p?.cover?.small) && httpsUrl(p?.cover?.large) ? { small: p.cover.small, large: p.cover.large, alt: text(p.cover.alt) } : null,
      reviewerName: text(p?.reviewerName),
      publishedAt: isoDate(p?.publishedAt),
      updatedAt: isoDate(p?.updatedAt) ?? isoDate(p?.publishedAt),
    }))
    .filter((p) => SLUG.test(p.slug) && p.slug.length <= 80 && p.title && p.publishedAt)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export async function loadCatalog(env = process.env) {
  if (!env.CATALOG_URL) return fromSample();
  if (!env.CATALOG_TOKEN) throw new Error('catalog: CATALOG_URL is set but CATALOG_TOKEN is missing');
  return fromDashboard(env.CATALOG_URL, env.CATALOG_TOKEN);
}
