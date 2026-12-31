import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTotals,
  isItemDiscountEligible,
  memberRate,
  cartFingerprint,
  stableOrderRef,
  buildWhatsAppMessage,
  whatsAppUrl,
  rewardPreview,
  couponPreview,
} from './order.js';
import { DISCOUNT_CONFIG } from '../data.js';

const neb = { sku: 'T-NEB', name: 'Portable Nebulizer Machine', pack: '1 machine', category: 'medical-devices', price: 700, rxRequired: false, discountEligible: true }; // eligible
const formula = { sku: 'T-INF', name: 'Infant formula', pack: '400 g', category: 'infant-formula', price: 920, rxRequired: false, discountEligible: false }; // excluded category
const rxItem = { sku: 'T-RX', name: 'Rx medicine', pack: '10 tablets', category: 'medical-items', price: 450, rxRequired: true, discountEligible: true }; // rxRequired

test('guest receives 0% discount across all items', () => {
  const totals = calculateTotals([{ ...neb, qty: 2 }], { isMember: false, discountConfig: DISCOUNT_CONFIG });
  assert.equal(totals.subtotal, 1400);
  assert.equal(totals.discountAmount, 0);
  assert.equal(totals.total, 1400);
});

test('logged-in member receives 5% discount only on eligible items, never on Rx or infant formula, and never twice', () => {
  const cart = [
    { ...neb, qty: 2 },     // 1400 -> 5% = 70
    { ...formula, qty: 1 }, // 920 -> excluded = 0
    { ...rxItem, qty: 1 },  // 450 -> rx excluded = 0
  ];
  const first = calculateTotals(cart, { isMember: true, discountConfig: DISCOUNT_CONFIG });
  const second = calculateTotals(cart, { isMember: true, discountConfig: DISCOUNT_CONFIG });
  assert.equal(first.subtotal, 2770);
  assert.equal(first.eligibleSubtotal, 1400);
  assert.equal(first.excludedSubtotal, 1370);
  assert.equal(first.discountAmount, 70);
  assert.equal(first.total, 2700);
  assert.equal(first.hasRxItems, true);
  assert.equal(first.hasExcludedItems, true);
  assert.equal(second.total, first.total);
});

test('admin can disable discount globally', () => {
  const disabled = { ...DISCOUNT_CONFIG, enabled: false };
  const totals = calculateTotals([{ ...neb, qty: 1 }], { isMember: true, discountConfig: disabled });
  assert.equal(totals.discountAmount, 0);
  assert.equal(totals.total, 700);
});

test('stableOrderRef avoids duplicate order references on page refresh for unchanged cart', () => {
  const fp = cartFingerprint([{ sku: 'JP-DEV-001', qty: 2 }], true, 'delivery');
  const first = stableOrderRef(fp, null, new Date('2026-12-13T10:15:30Z'));
  const refreshed = stableOrderRef(fp, first, new Date('2026-12-13T10:18:45Z'));
  assert.equal(refreshed.orderRef, first.orderRef);
  assert.equal(refreshed.reused, true);

  const changedFp = cartFingerprint([{ sku: 'JP-DEV-001', qty: 3 }], true, 'delivery');
  const updated = stableOrderRef(changedFp, first, new Date('2026-12-13T10:19:00Z'));
  assert.notEqual(updated.orderRef, first.orderRef);
  assert.equal(updated.reused, false);
});

test('Member WhatsApp message includes member details and NEVER includes public Rx file URLs', () => {
  const totals = calculateTotals([{ ...neb, qty: 2 }, { ...rxItem, qty: 1 }], {
    isMember: true,
    discountConfig: DISCOUNT_CONFIG,
  });
  const msg = buildWhatsAppMessage({
    orderRef: 'JP-20261213-4821',
    customer: {
      name: 'Sita Gurung',
      email: 'sita@example.com',
      mobile: '9846012345',
      fulfillment: 'delivery',
      address: 'Birauta Chowk, Pokhara-17',
      notes: 'Call before arrival',
    },
    totals,
    isMember: true,
    rxSummary: { fileCount: 2, filenames: ['rx1.jpg', 'rx2.pdf'] },
  });

  assert.match(msg, /Customer Type: Member/);
  assert.match(msg, /Order Reference: #JP-20261213-4821/);
  assert.match(msg, /Order Status: Pending Confirmation/);
  assert.match(msg, /Member Details:/);
  assert.match(msg, /Sita Gurung/);
  assert.match(msg, /sita@example\.com/);
  assert.match(msg, /9846012345/);
  assert.match(msg, /Birauta Chowk, Pokhara-17/);
  assert.match(msg, /Portable Nebulizer Machine/);
  assert.match(msg, /x 2 @ Rs\. 700 = Rs\. 1,400/);
  assert.match(msg, /Member Discount \(5% on eligible items\): -Rs\. 70/);
  assert.match(msg, /Final Order Total: Rs\. 1,780/);
  assert.match(msg, /Call before arrival/);
  assert.match(msg, /2 file\(s\) attached privately under Order Ref #JP-20261213-4821/);
  assert.doesNotMatch(msg, /https?:\/\//i);

  const url = whatsAppUrl(msg);
  assert.ok(url.startsWith('https://wa.me/9779867887979?text='));
});

test('Non-Member WhatsApp message includes ONLY products and price (no personal details)', () => {
  const totals = calculateTotals([{ ...neb, qty: 2 }], {
    isMember: false,
    discountConfig: DISCOUNT_CONFIG,
  });
  const msg = buildWhatsAppMessage({
    orderRef: 'JP-20261221-1020',
    customer: {
      name: 'Should Not Appear',
      email: 'hidden@example.com',
      mobile: '9800000000',
      address: 'Secret Address',
    },
    totals,
    isMember: false,
  });

  assert.match(msg, /Customer Type: Non-Member \(Guest\)/);
  assert.match(msg, /Order Reference: #JP-20261221-1020/);
  assert.match(msg, /Portable Nebulizer Machine/);
  assert.match(msg, /x 2 @ Rs\. 700 = Rs\. 1,400/);
  assert.match(msg, /Total: Rs\. 1,400/);
  assert.doesNotMatch(msg, /Member Details:/);
  assert.doesNotMatch(msg, /Customer Details:/);
  assert.doesNotMatch(msg, /Should Not Appear/);
  assert.doesNotMatch(msg, /hidden@example\.com/);
  assert.doesNotMatch(msg, /9800000000/);
  assert.doesNotMatch(msg, /Secret Address/);
  assert.doesNotMatch(msg, /Member Discount/);
});

test('a product rate set in the dashboard wins over the sample config, line by line', () => {
  const items = [
    { sku: 'A', name: 'A', price: 1000, qty: 1, category: 'skin-care', memberDiscountPct: 20 },
    { sku: 'B', name: 'B', price: 1000, qty: 1, category: 'infant-formula', memberDiscountPct: 12 },
    { sku: 'C', name: 'C', price: 1000, qty: 1, category: 'skin-care', rxRequired: true, memberDiscountPct: 0 },
  ];
  assert.equal(memberRate(items[0]), 0.2);
  assert.equal(memberRate(items[1]), 0.12, 'the dashboard already applied category and Rx rules');
  assert.equal(isItemDiscountEligible(items[2]), false);
  const t = calculateTotals(items, { isMember: true });
  assert.deepEqual(t.lines.map((l) => l.lineDiscount), [200, 120, 0]);
  assert.equal(t.total, 2680);
  assert.equal(t.discountRate, null, 'mixed rates have no single percentage');
  const msg = buildWhatsAppMessage({ ref: 'JP-1', customer: { name: 'X', phone: '9800000000' }, fulfillment: 'pickup', address: '', totals: t, isMember: true });
  assert.match(msg, /Member Discount: -Rs\. 320/);
  const same = calculateTotals([items[0], { ...items[1], memberDiscountPct: 20 }], { isMember: true });
  assert.equal(same.discountRate, 0.2);
});

test('unpriced-only cart lists Price to be confirmed (never Rs. 0) for both Member and Non-Member', () => {
  const unpriced = { sku: 'T-ASK', name: 'Digital Blood Pressure Monitor', pack: '1 box', category: 'medical-devices', price: null, rxRequired: false, discountEligible: true };

  const memberTotals = calculateTotals([{ ...unpriced, qty: 2 }], { isMember: true, discountConfig: DISCOUNT_CONFIG });
  assert.equal(memberTotals.hasPricedItems, false);
  assert.equal(memberTotals.hasUnpricedItems, true);
  assert.equal(memberTotals.lines[0].priced, false);
  assert.equal(memberTotals.lines[0].unitPrice, null);
  assert.equal(memberTotals.lines[0].lineTotal, null);
  assert.equal(memberTotals.subtotal, 0);

  const memberMsg = buildWhatsAppMessage({
    orderRef: 'JP-20261222-1111',
    customer: { name: 'Sita Gurung', email: 'sita@example.com', mobile: '9846012345' },
    totals: memberTotals,
    isMember: true,
  });
  assert.match(memberMsg, /Customer Type: Member/);
  assert.match(memberMsg, /Sita Gurung/);
  assert.match(memberMsg, /sita@example\.com/);
  assert.match(memberMsg, /9846012345/);
  assert.match(memberMsg, /Digital Blood Pressure Monitor \(1 box\) x 2 — Price to be confirmed/);
  assert.match(memberMsg, /Total: Price to be confirmed on WhatsApp \(member discount applies on eligible items\)/);
  assert.doesNotMatch(memberMsg, /Rs\. 0/);

  const guestTotals = calculateTotals([{ ...unpriced, qty: 1 }], { isMember: false, discountConfig: DISCOUNT_CONFIG });
  const guestMsg = buildWhatsAppMessage({
    orderRef: 'JP-20261222-2222',
    customer: null,
    totals: guestTotals,
    isMember: false,
  });
  assert.match(guestMsg, /Customer Type: Non-Member \(Guest\)/);
  assert.match(guestMsg, /Digital Blood Pressure Monitor \(1 box\) x 1 — Price to be confirmed/);
  assert.match(guestMsg, /Total: Price to be confirmed on WhatsApp$/m);
  assert.doesNotMatch(guestMsg, /Member Details:/);
  assert.doesNotMatch(guestMsg, /Rs\. 0/);
});

test('mixed priced and unpriced cart computes totals only on priced items and flags unpriced item', () => {
  const unpriced = { sku: 'T-ASK', name: 'Digital Blood Pressure Monitor', pack: '1 box', category: 'medical-devices', price: null, rxRequired: false, discountEligible: true };

  const memberTotals = calculateTotals([{ ...neb, qty: 1 }, { ...unpriced, qty: 2 }], { isMember: true, discountConfig: DISCOUNT_CONFIG });
  assert.equal(memberTotals.hasPricedItems, true);
  assert.equal(memberTotals.hasUnpricedItems, true);
  assert.equal(memberTotals.subtotal, 700);
  assert.equal(memberTotals.discountAmount, 35);
  assert.equal(memberTotals.total, 665);

  const memberMsg = buildWhatsAppMessage({
    orderRef: 'JP-20261222-3333',
    customer: { name: 'Sita Gurung', email: 'sita@example.com', mobile: '9846012345' },
    totals: memberTotals,
    isMember: true,
  });
  assert.match(memberMsg, /Portable Nebulizer Machine \(1 machine\) x 1 @ Rs\. 700 = Rs\. 700/);
  assert.match(memberMsg, /Digital Blood Pressure Monitor \(1 box\) x 2 — Price to be confirmed/);
  assert.match(memberMsg, /Priced Items Subtotal: Rs\. 700/);
  assert.match(memberMsg, /Member Discount \(5% on eligible items\): -Rs\. 35/);
  assert.match(memberMsg, /Priced Items Total: Rs\. 665 \(\+ price of unpriced item\(s\) to be confirmed on WhatsApp\)/);

  const guestTotals = calculateTotals([{ ...neb, qty: 1 }, { ...unpriced, qty: 2 }], { isMember: false, discountConfig: DISCOUNT_CONFIG });
  const guestMsg = buildWhatsAppMessage({
    orderRef: 'JP-20261222-4444',
    customer: null,
    totals: guestTotals,
    isMember: false,
  });
  assert.match(guestMsg, /Customer Type: Non-Member \(Guest\)/);
  assert.match(guestMsg, /Priced Items Total: Rs\. 700 \(\+ price of unpriced item\(s\) to be confirmed on WhatsApp\)/);
  assert.doesNotMatch(guestMsg, /Member Details:/);
});

test('sizes: the chosen size sets the price; a product without sizes ignores the size', async () => {
  const { withSize, sizePriceRange, cartKey, nameWithSize } = await import('./order.js');
  const brace = { sku: 'KNEE-01', name: 'Knee Brace', price: 800, sizes: [{ label: 'M', price: null }, { label: 'XL', price: 950 }] };
  assert.equal(withSize(brace, 'm').price, 800);
  assert.equal(withSize(brace, 'm').size, 'M');
  assert.equal(withSize(brace, 'XL').price, 950);
  assert.equal(withSize(brace, ''), null);
  assert.equal(withSize(brace, 'S'), null);
  assert.equal(withSize({ sku: 'A', price: 5 }, 'M').size, '');
  assert.deepEqual(sizePriceRange(brace), { price: 800, mrp: null, from: true });
  assert.deepEqual(sizePriceRange({ price: 300, sizes: [{ label: 'S', price: null }, { label: 'M', price: null }] }), { price: 300, mrp: null, from: false });
  assert.deepEqual(sizePriceRange({ price: null, sizes: [{ label: 'S', price: null }] }), { price: null, mrp: null, from: false });
  // Special price per size: each size's own MRP shows crossed out; a size without one uses the product's.
  const shirt = { sku: 'TS', price: 1000, mrp: 1200, sizes: [{ label: 'S', price: 950, mrp: 1000 }, { label: 'M', price: 1050, mrp: 1100 }, { label: 'L', price: 1100 }] };
  assert.deepEqual([withSize(shirt, 'S').price, withSize(shirt, 'S').mrp], [950, 1000]);
  assert.deepEqual([withSize(shirt, 'L').price, withSize(shirt, 'L').mrp], [1100, 1200]);
  assert.deepEqual(sizePriceRange(shirt), { price: 950, mrp: 1000, from: true });
  assert.equal(cartKey(withSize(brace, 'XL')), 'KNEE-01|XL');
  assert.equal(cartKey({ sku: 'A' }), 'A');
  assert.equal(nameWithSize(withSize(brace, 'XL')), 'Knee Brace (Size: XL)');
});

test('sizes: the WhatsApp message names the size', async () => {
  const { buildWhatsAppMessage, calculateTotals, withSize } = await import('./order.js');
  const brace = { sku: 'KNEE-01', name: 'Knee Brace', pack: '1 piece', category: 'orthopedic-supports', price: 800, discountEligible: true, sizes: [{ label: 'XL', price: 950 }] };
  const totals = calculateTotals([{ ...withSize(brace, 'XL'), qty: 2 }]);
  const msg = buildWhatsAppMessage({ totals, orderRef: 'JP-20261225-ABCD' });
  assert.match(msg, /Knee Brace \(Size: XL\) \(1 piece\) x 2 @ Rs\. 950 = Rs\. 1,900/);
});

test('Lucky Draw: the WhatsApp message shows the reward the server saved and the lower total', () => {
  const totals = calculateTotals([{ ...neb, qty: 2 }], { isMember: true, discountConfig: DISCOUNT_CONFIG }); // 1400 - 70 = 1330
  const base = { orderRef: 'JP-20261225-AB12', customer: { name: 'Sita', mobile: '9846012345', fulfillment: 'delivery' }, totals, isMember: true };
  const msg = buildWhatsAppMessage({ ...base, reward: { prize: 'rs50', label: 'Rs. 50 off', amount: 50, discount: 50 } });
  assert.match(msg, /Lucky Draw Reward \(Rs\. 50 off\): -Rs\. 50/);
  assert.match(msg, /Final Order Total: Rs\. 1,280/);
  const free = buildWhatsAppMessage({ ...base, reward: { prize: 'free_delivery', label: 'Free Delivery', amount: 0, discount: 0 } });
  assert.match(free, /Lucky Draw Reward: Free Delivery \(no delivery charge\)/);
  assert.match(free, /Final Order Total: Rs\. 1,330/);
  assert.doesNotMatch(buildWhatsAppMessage(base), /Lucky Draw/);
  // A guest message never carries a reward, whatever is passed in.
  assert.doesNotMatch(buildWhatsAppMessage({ ...base, isMember: false, reward: { prize: 'rs100', label: 'x', amount: 100, discount: 100 } }), /Lucky Draw/);
});

test('Lucky Draw: unpriced items get the reward noted for staff to take off', () => {
  const unpriced = { ...neb, sku: 'T-ASK', price: null };
  const totals = calculateTotals([{ ...unpriced, qty: 1 }], { isMember: true, discountConfig: DISCOUNT_CONFIG });
  const msg = buildWhatsAppMessage({ orderRef: 'JP-20261225-AB13', customer: { name: 'Sita' }, totals, isMember: true, reward: { prize: 'rs100', label: 'Rs. 100 off', amount: 100, discount: 0 } });
  assert.match(msg, /Please take the remaining Rs\. 100 off the confirmed price/);
});

test('Lucky Draw: the cart preview follows the server rule', () => {
  const t = (total, hasUnpricedItems = false) => ({ total, hasUnpricedItems });
  const w = (prize, amount) => ({ prize, label: prize, amount, state: 'waiting' });
  assert.equal(rewardPreview(w('rs50', 50), t(500)).discount, 50);
  assert.equal(rewardPreview(w('rs100', 100), t(60)).discount, 60);
  assert.equal(rewardPreview(w('rs10', 10), t(0)), null);
  assert.equal(rewardPreview(w('rs10', 10), t(0, true)).discount, 0);
  assert.equal(rewardPreview(w('free_delivery', 0), t(300), 'pickup'), null);
  assert.equal(rewardPreview(w('free_delivery', 0), t(300), 'delivery').prize, 'free_delivery');
  assert.equal(rewardPreview({ ...w('rs50', 50), state: 'used' }, t(500)), null);
  assert.equal(rewardPreview(null, t(500)), null);
});

// The same cases as app/src/features/coupons/coupons.test.ts: the preview must match the server.
const couponCart = (items) => calculateTotals(items, { isMember: true, discountConfig: DISCOUNT_CONFIG });
const goods = (price, o = {}) => ({ sku: 'C-1', name: 'Cream', pack: '1 jar', price, qty: 1, discountEligible: true, memberDiscountPct: 5, rxRequired: false, ...o });

test('coupon preview: after the member discount, within its limits, not on Rx or no-discount items', () => {
  const pct = { code: 'TEN', kind: 'percent', value: 10, maxDiscount: null, minOrder: null };
  const off = { code: 'HUNDRED', kind: 'amount', value: 100, maxDiscount: null, minOrder: null };
  const cart = couponCart([goods(1400)]);
  assert.equal(cart.total, 1330);
  assert.equal(couponPreview(pct, cart).discount, 133);
  assert.equal(couponPreview({ ...pct, maxDiscount: 50 }, cart).discount, 50);
  assert.equal(couponPreview(off, cart).discount, 100);
  const mixed = couponCart([goods(60, { memberDiscountPct: 0 }), goods(500, { sku: 'R', rxRequired: true, memberDiscountPct: 0 }), goods(300, { sku: 'N', discountEligible: false })]);
  assert.equal(couponPreview(off, mixed).discount, 60);
  assert.equal(couponPreview(pct, couponCart([goods(500, { rxRequired: true })])).ok, false);
  assert.match(couponPreview({ ...off, minOrder: 1500 }, cart).error, /Rs\. 1,500 or more\. Add Rs\. 170 more/);
  const later = couponPreview(off, couponCart([goods(40, { memberDiscountPct: 0 }), goods(null, { sku: 'U' })]));
  assert.deepEqual([later.discount, later.rest], [40, true]);
});

test('coupon in the WhatsApp message lowers the total; without one nothing changes', () => {
  const totals = couponCart([goods(1400)]);
  const base = { orderRef: 'JP-20270101-AAAA', customer: { name: 'A' }, totals, isMember: true };
  const plain = buildWhatsAppMessage(base);
  assert.doesNotMatch(plain, /Coupon/);
  assert.match(plain, /Final Order Total: Rs\. 1,330/);
  const msg = buildWhatsAppMessage({ ...base, coupon: { code: 'TEN', label: '10% off', discount: 133, note: '' } });
  assert.match(msg, /Coupon TEN \(10% off\): -Rs\. 133\nFinal Order Total: Rs\. 1,197/);
  assert.doesNotMatch(buildWhatsAppMessage({ ...base, isMember: false, coupon: { code: 'TEN', label: '10% off', discount: 133 } }), /Coupon/);
});

test('an order reference changes with the coupon, and is unchanged without one', () => {
  const items = [goods(100)];
  assert.equal(cartFingerprint(items, true, 'delivery', undefined), cartFingerprint(items, true, 'delivery'));
  assert.notEqual(cartFingerprint(items, true, 'delivery', 'TEN'), cartFingerprint(items, true, 'delivery'));
});
