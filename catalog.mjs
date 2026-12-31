// Where the shop's categories and products come from, at build time only.
// CATALOG_URL + CATALOG_TOKEN set (Vercel, or .env locally): the dashboard's published catalog.
// Not set: the sample catalog in data.js (the original preview site).
// The build stops if the dashboard can't be read or has nothing published, so Vercel
// keeps serving the last good site instead of an empty shop.
import { CATEGORIES as SAMPLE_CATEGORIES } from './data.js';
import { DEFAULT_PRIZES, readPrizes } from './src/lucky-wheel.js';

const httpsUrl = (v) => (typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/.test(v) ? v : null);
const text = (v) => (typeof v === 'string' && v.trim() ? v : '');
// A member discount % from the dashboard; anything else means "use data.js's rules".
export const pct = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? v : undefined);
const price = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

// Category pictures are site artwork (images/*.webp), kept by slug.
const artFor = (slug) => SAMPLE_CATEGORIES.find((c) => c.slug === slug)?.image ?? null;

function fromSample() {
  return {
    source: 'no dashboard (CATALOG_URL not set): an empty shop',
    CATEGORIES: SAMPLE_CATEGORIES,
    PRODUCTS: [], // products come only from the dashboard
    POSTS: [], // the sample site has no blog: its link and pages appear only with real posts
    BANNER: {}, // every home banner screen shows the site's own design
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
    photo: httpsUrl(c.image?.small), // uploaded in the dashboard: wins over the site artwork
    subcategories: Array.isArray(c.subcategories) ? c.subcategories.map(String) : [],
  }));
  const PRODUCTS = data.products.map((p) => {
    // Every photo, in the order set in the dashboard. The first is the main one (cards, cart, search).
    const images = readImages(p.images);
    const first = images[0] ?? null;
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
      outOfStock: p.outOfStock === true,
      discountEligible: p.discountEligible !== false,
      memberDiscountPct: pct(p.memberDiscountPct),
      shortDesc: text(p.shortDesc),
      usage: text(p.usage),
      storage: text(p.storage),
      complianceNote: text(p.complianceNote),
      sizes: readSizes(p.sizes),
      img: first?.small ?? null,
      imgLarge: first?.large ?? null,
      images,
      updatedAt: isoDate(p.updatedAt),
    };
  });
  // Each product gets its own page at /product/<slug>/, named after the product (the SKU is added only to break a tie).
  const taken = new Set();
  for (const p of PRODUCTS) {
    const base = slugify(p.name) || slugify(p.sku) || 'product';
    p.slug = taken.has(base) ? `${base}-${slugify(p.sku)}` : base;
    taken.add(p.slug);
  }
  // A category added in the dashboard has no artwork: show its first product photo instead.
  for (const c of CATEGORIES) if (!c.image) c.img = PRODUCTS.find((p) => p.category === c.slug && p.img)?.img ?? null;
  if (!PRODUCTS.length) throw new Error('catalog: no published products; not replacing the live site with an empty shop');
  return { source: `dashboard (${data.generatedAt})`, CATEGORIES, PRODUCTS, POSTS: readPosts(data.posts), BANNER: readBanner(data.banner), MEMBER_PCT: pct(data.memberDiscount?.standardPct), LUCKY_DRAW: data.luckyDraw === true, LUCKY_PRIZES: readPrizes(data.luckyDrawPrizes) ?? DEFAULT_PRIZES, COUPONS: readCoupons(data.coupons) };
}

const count = (v) => (Number.isInteger(v) && v > 0 ? v : null);
/** Coupons shown to everyone (the feed never sends private ones). A coupon with a bad code or discount is skipped. */
export function readCoupons(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((c) => ({
      code: String(c?.code ?? ''),
      name: text(c?.name),
      kind: c?.kind,
      value: count(c?.value),
      maxDiscount: count(c?.maxDiscount),
      minOrder: count(c?.minOrder),
      firstOrderOnly: c?.firstOrderOnly === true,
      startsAt: isoDate(c?.startsAt),
      endsAt: isoDate(c?.endsAt),
    }))
    .filter((c) => /^[A-Z0-9]{3,20}$/.test(c.code) && c.name && c.value && (c.kind === 'amount' || (c.kind === 'percent' && c.value <= 100)))
    .slice(0, 10);
}

export const slugify = (s) => String(s ?? '').normalize('NFKD').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/; // also a folder name in dist/: never anything else
const isoDate = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);

/** A product's sizes from the feed: a name (up to 40 characters, no repeats) and an optional own price; up to 20. */
export function readSizes(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list
    .map((s) => ({ label: typeof s?.label === 'string' ? s.label.trim().slice(0, 40) : '', price: price(s?.price), mrp: price(s?.mrp) }))
    .filter((s) => s.label && !seen.has(s.label.toLowerCase()) && seen.add(s.label.toLowerCase()))
    .slice(0, 20);
}

/** A product's photos from the feed: both sizes must be https links; up to 8 (the dashboard's limit). */
export function readImages(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((i) => ({ small: httpsUrl(i?.small), large: httpsUrl(i?.large), width: Number.isInteger(i?.width) ? i.width : null, height: Number.isInteger(i?.height) ? i.height : null }))
    .filter((i) => i.small && i.large)
    .slice(0, 8);
}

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
      // The product the post is about (its SKU), or null.
      productSku: typeof p?.productSku === 'string' && /^[A-Za-z0-9._-]{1,40}$/.test(p.productSku) ? p.productSku : null,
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

// The home banner screens, in slide order. Must match the dashboard (app/src/features/banner/slides.ts).
export const BANNER_SLOTS = ['offer', 'rx', 'surgical', 'members'];
// Where tapping a banner photo goes: '', a page of this site, 'product:<SKU>' or 'whatsapp'. Never another site.
export const BANNER_LINK = /^(|whatsapp|product:[A-Za-z0-9._-]{1,40}|\/(?![/\\])[A-Za-z0-9/?=&._-]{0,200})$/;
const px = (v) => (Number.isInteger(v) && v > 0 && v <= 10000 ? v : null);

/** Screens the pharmacy gave its own photo, by slot. A screen without a photo or description keeps the design. */
export function readBanner(list) {
  const out = {};
  if (!Array.isArray(list)) return out;
  for (const b of list) {
    const slot = b?.slot;
    const alt = text(b?.alt).trim().slice(0, 200);
    const src = httpsUrl(b?.wide?.src);
    const src2x = httpsUrl(b?.wide?.src2x);
    if (!BANNER_SLOTS.includes(slot) || out[slot] || !alt || !src || !src2x) continue;
    const phone = httpsUrl(b?.phone?.src);
    out[slot] = {
      alt,
      link: typeof b.link === 'string' && BANNER_LINK.test(b.link) ? b.link : '',
      wide: { src, src2x, width: px(b.wide.width) ?? 2400, height: px(b.wide.height) ?? 1000 },
      phone: phone ? { src: phone, width: px(b.phone.width) ?? 1080, height: px(b.phone.height) ?? 1280 } : null,
    };
  }
  return out;
}
