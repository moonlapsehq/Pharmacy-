// Shared by server and browser: the screens of the website's home banner, in the order they slide.
export const BANNER_SLOTS = [
  { slot: 'offer', label: 'Offer', design: 'Blue screen with the product marked "On offer". Hidden while no product is on offer.' },
  { slot: 'rx', label: 'Prescriptions', design: 'Dark screen: send your prescription, we confirm on WhatsApp.' },
  { slot: 'surgical', label: 'Surgical products', design: 'Light screen listing surgical products.' },
  { slot: 'members', label: 'Members', design: 'Deep blue screen: members save on eligible items.' },
] as const;
export type BannerSlot = (typeof BANNER_SLOTS)[number]['slot'];
export type BannerKind = 'wide' | 'phone';

export const isBannerSlot = (v: unknown): v is BannerSlot => BANNER_SLOTS.some((s) => s.slot === v);
export const isBannerKind = (v: unknown): v is BannerKind => v === 'wide' || v === 'phone';

/** Stored sizes: the wide photo at 1× and 2× of the 1240 px banner; the phone photo once. */
export const BANNER_SIZES = { wide: [1280, 2560], phone: [1280] } as const;
export const BANNER_MIN = { wide: { width: 1200, height: 400 }, phone: { width: 600, height: 600 } } as const;
export const BANNER_KIND = {
  wide: { label: 'Computer photo (wide)', size: '2400 × 1000 px' },
  phone: { label: 'Phone photo (tall, optional)', size: '1080 × 1280 px' },
} as const;

/**
 * Where tapping the photo goes: '' (nowhere), a page of the website ('/shop/', '/shop/?cat=x'),
 * 'product:<SKU>' or 'whatsapp'. Never another website: the banner can't send people off-site.
 */
export const BANNER_LINK = /^(|whatsapp|product:[A-Za-z0-9._-]{1,40}|\/(?![/\\])[A-Za-z0-9/?=&._-]{0,200})$/;

export const BANNER_PAGES = [
  ['/shop/', 'Shop: all products'],
  ['/categories/', 'All categories'],
  ['/prescription/', 'Upload a prescription'],
  ['/register/', 'Create a free account'],
  ['/blog/', 'Blog'],
  ['/contact/', 'Contact & location'],
] as const;
