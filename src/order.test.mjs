import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTotals,
  cartFingerprint,
  stableOrderRef,
  buildWhatsAppMessage,
  whatsAppUrl,
} from './order.js';
import { DISCOUNT_CONFIG, PRODUCTS } from '../data.js';

const neb = PRODUCTS.find((p) => p.sku === 'JP-DEV-001'); // Rs 700, eligible
const formula = PRODUCTS.find((p) => p.sku === 'JP-INF-001'); // Rs 920, excluded category
const rxItem = PRODUCTS.find((p) => p.sku === 'JP-MED-003'); // Rs 450, rxRequired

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

test('WhatsApp message includes all required fields and NEVER includes public Rx file URLs', () => {
  const totals = calculateTotals([{ ...neb, qty: 2 }, { ...rxItem, qty: 1 }], {
    isMember: true,
    discountConfig: DISCOUNT_CONFIG,
  });
  const msg = buildWhatsAppMessage({
    orderRef: 'JP-20261213-4821',
    customer: {
      name: 'Sita Gurung',
      mobile: '9846012345',
      fulfillment: 'delivery',
      address: 'Birauta Chowk, Pokhara-17',
      notes: 'Call before arrival',
    },
    totals,
    isMember: true,
    rxSummary: { fileCount: 2, filenames: ['rx1.jpg', 'rx2.pdf'] },
  });

  assert.match(msg, /Order Reference: #JP-20261213-4821/);
  assert.match(msg, /Order Status: Pending Confirmation/);
  assert.match(msg, /Sita Gurung/);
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
