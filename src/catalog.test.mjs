import test from 'node:test';
import assert from 'node:assert/strict';
import { readBanner, BANNER_LINK, pct, readCoupons, readImages, readPosts, slugify } from '../catalog.mjs';

const post = (o = {}) => ({ slug: 'winter-care', title: 'Winter care', body: { type: 'doc', content: [] }, publishedAt: '2026-12-01T03:15:00Z', ...o });

test('posts with an unsafe web address are skipped (it becomes a folder name)', () => {
  const slugs = readPosts([post(), post({ slug: '../../etc' }), post({ slug: 'a/b' }), post({ slug: 'UPPER' }), post({ slug: '' })]).map((p) => p.slug);
  assert.deepEqual(slugs, ['winter-care']);
});

test('posts without a title or a real date are skipped; newest first', () => {
  const out = readPosts([post({ slug: 'old', publishedAt: '2026-01-01T00:00:00Z' }), post({ slug: 'new' }), post({ slug: 'x', title: '  ' }), post({ slug: 'y', publishedAt: 'soon' })]);
  assert.deepEqual(out.map((p) => p.slug), ['new', 'old']);
});

test('only https cover photos; labels are strings, at most 10', () => {
  const [p] = readPosts([post({ cover: { small: 'http://x/a.webp', large: 'https://x/b.webp' }, labels: ['Skin', 3, '', ...Array(12).fill('L')] })]);
  assert.equal(p.cover, null);
  assert.equal(p.labels.length, 10);
  assert.equal(p.labels[0], 'Skin');
  assert.deepEqual(readPosts(null), []);
});

test('member discount percentages from the feed: only numbers from 0 to 100 are trusted', () => {
  assert.equal(pct(12.5), 12.5);
  assert.equal(pct(0), 0);
  for (const bad of [-1, 101, '10', null, undefined, NaN, Infinity]) assert.equal(pct(bad), undefined, String(bad));
});

test('product web addresses are safe folder names made from the product name', () => {
  assert.equal(slugify('Crepe Bandage, Gauze & Surgical Gloves'), 'crepe-bandage-gauze-and-surgical-gloves');
  assert.equal(slugify('../../etc/passwd'), 'etc-passwd');
  assert.equal(slugify('Paracetamol 500mg (10 tablets)'), 'paracetamol-500mg-10-tablets');
  assert.equal(slugify('जैमिनी'), '');
  assert.match(slugify('x'.repeat(200)), /^x{80}$/);
});

test('home banner: only complete photo screens, safe links only', () => {
  const wide = { src: 'https://img.example/w-1280.webp', src2x: 'https://img.example/w-2560.webp', width: 2400, height: 1000 };
  const b = readBanner([
    { slot: 'offer', alt: 'Nebulizer, Rs 700', link: 'product:NEB-1', wide, phone: { src: 'https://img.example/p.webp', width: 1080, height: 1280 } },
    { slot: 'rx', alt: '', link: '/shop/', wide },                                  // no description: keeps the design
    { slot: 'surgical', alt: 'Gloves', link: 'https://evil.example/', wide },       // off-site link dropped, photo kept
    { slot: 'members', alt: 'x', wide: { ...wide, src: 'javascript:alert(1)' } },  // bad photo address: keeps the design
    { slot: '../etc', alt: 'x', wide },
  ]);
  assert.deepEqual(Object.keys(b), ['offer', 'surgical']);
  assert.equal(b.offer.link, 'product:NEB-1');
  assert.equal(b.offer.phone.width, 1080);
  assert.equal(b.surgical.link, '');
  assert.deepEqual(readBanner(null), {});
  assert.ok(!BANNER_LINK.test('//evil.example') && BANNER_LINK.test('/shop/?cat=surgical-products'));
});

test('a product keeps all its photos, in order, and drops bad ones', () => {
  const ph = (n) => ({ small: `https://s.example/p${n}-600.webp`, large: `https://s.example/p${n}-1200.webp`, width: 1200, height: 900 });
  const out = readImages([ph(1), ph(2), { small: 'http://plain/x.webp', large: 'https://s.example/x.webp' }, ph(3), null]);
  assert.deepEqual(out.map((i) => i.small), [ph(1).small, ph(2).small, ph(3).small]);
  assert.equal(out[0].width, 1200);
  assert.deepEqual(readImages(undefined), []);
  assert.equal(readImages(Array.from({ length: 12 }, (_, i) => ph(i))).length, 8);
});

test('sizes from the feed: names trimmed and unique, bad prices dropped, at most 20', async () => {
  const { readSizes } = await import('../catalog.mjs');
  assert.deepEqual(readSizes([{ label: ' M ', price: null }, { label: 'm', price: 5 }, { label: 'XL', price: 950 }, { label: '', price: 1 }, { label: 'L', price: -3 }, null]), [
    { label: 'M', price: null, mrp: null },
    { label: 'XL', price: 950, mrp: null },
    { label: 'L', price: null, mrp: null },
  ]);
  assert.deepEqual(readSizes([{ label: 'XL', price: 1050, mrp: 1100 }, { label: 'S', price: 950, mrp: 'x' }]), [
    { label: 'XL', price: 1050, mrp: 1100 },
    { label: 'S', price: 950, mrp: null },
  ]);
  assert.deepEqual(readSizes(undefined), []);
  assert.equal(readSizes(Array.from({ length: 30 }, (_, i) => ({ label: `S${i}` }))).length, 20);
});

test('coupons from the feed: only complete ones with a safe code; private rules never invented', () => {
  const c = { code: 'WELCOME10', name: 'Welcome', kind: 'percent', value: 10, maxDiscount: null, minOrder: 500, firstOrderOnly: true, startsAt: null, endsAt: '2027-01-31T12:00:00Z' };
  const out = readCoupons([c, { ...c, code: '<b>' }, { ...c, value: 101 }, { ...c, kind: 'free' }, { ...c, name: '' }, null]);
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].minOrder, out[0].firstOrderOnly, out[0].endsAt], [500, true, '2027-01-31T12:00:00.000Z']);
  assert.deepEqual(readCoupons(undefined), []);
});
