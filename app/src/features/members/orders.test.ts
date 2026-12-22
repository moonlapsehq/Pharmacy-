import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canTransitionOrderStatus,
  computeServerOrderLines,
  generateOrderRef,
  mergeRequestedItems,
  type OrderProductRow,
} from './orders';

const RULES = { standardPct: 5, onRx: false };
const CATS = new Map<string, string | number | null>([
  ['cat-dev', null],
  ['cat-skin', 10],
  ['cat-formula', 0],
]);

const PRODUCTS: OrderProductRow[] = [
  { id: 'p1', sku: 'NEB-01', name: 'Nebulizer', pack: '1 box', categoryId: 'cat-dev', price: '700', discountEligible: true, memberDiscountPct: null, rxRequired: false },
  { id: 'p2', sku: 'CREAM-01', name: 'Sunscreen', pack: '50 g', categoryId: 'cat-skin', price: '500', discountEligible: true, memberDiscountPct: 20, rxRequired: false },
  { id: 'p3', sku: 'SUR-01', name: 'Gauze Pack', pack: '1 pack', categoryId: 'cat-dev', price: null, discountEligible: true, memberDiscountPct: null, rxRequired: false },
  { id: 'p4', sku: 'RX-01', name: 'Rx Medicine', pack: '10 tabs', categoryId: 'cat-dev', price: '400', discountEligible: true, memberDiscountPct: null, rxRequired: true },
];

test('generateOrderRef produces JP-YYYYMMDD-XXXX format', () => {
  const ref = generateOrderRef(new Date('2026-12-22T12:00:00Z'));
  assert.match(ref, /^JP-20261222-[A-Z2-9]{4}$/);
});

test('mergeRequestedItems combines duplicate SKUs and caps qty at 999', () => {
  const merged = mergeRequestedItems([
    { sku: 'NEB-01', qty: 2 },
    { sku: ' NEB-01 ', qty: 3 },
    { sku: 'CREAM-01', qty: 2000 },
  ]);
  assert.deepEqual(merged, [
    { sku: 'NEB-01', qty: 5 },
    { sku: 'CREAM-01', qty: 999 },
  ]);
});

test('computeServerOrderLines applies discount precedence, handles unpriced items and rejects unknown SKUs', () => {
  const bad = computeServerOrderLines([{ sku: 'NOPE', qty: 1 }], PRODUCTS, CATS, RULES);
  assert.equal(bad.ok, false);

  const res = computeServerOrderLines(
    [
      { sku: 'NEB-01', qty: 2 },   // 1400 @ 5% = 70 off
      { sku: 'CREAM-01', qty: 1 }, // 500 @ 20% = 100 off (product % beats category 10%)
      { sku: 'SUR-01', qty: 1 },   // unpriced
      { sku: 'RX-01', qty: 1 },    // 400 @ 0% (Rx excluded)
    ],
    PRODUCTS,
    CATS,
    RULES
  );
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.data.subtotal, 2300);
  assert.equal(res.data.discountAmount, 170);
  assert.equal(res.data.total, 2130);
  assert.equal(res.data.hasPricedItems, true);
  assert.equal(res.data.hasUnpricedItems, true);
  assert.equal(res.data.hasRxItems, true);
  assert.equal(res.data.lines[2].unitPrice, null);
  assert.equal(res.data.lines[2].lineTotal, null);
});

test('canTransitionOrderStatus allows only valid lifecycle steps', () => {
  assert.equal(canTransitionOrderStatus('pending', 'approved'), true);
  assert.equal(canTransitionOrderStatus('pending', 'cancelled'), true);
  assert.equal(canTransitionOrderStatus('pending', 'completed'), false);
  assert.equal(canTransitionOrderStatus('approved', 'completed'), true);
  assert.equal(canTransitionOrderStatus('approved', 'cancelled'), true);
  assert.equal(canTransitionOrderStatus('completed', 'cancelled'), false);
  assert.equal(canTransitionOrderStatus('cancelled', 'approved'), false);
});
