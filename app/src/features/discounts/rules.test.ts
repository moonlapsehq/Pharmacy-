import test from 'node:test';
import assert from 'node:assert/strict';
import { memberDiscountPct, discountSource } from './rules';

const rules = { standardPct: 10, onRx: false };
const item = (o: Partial<Parameters<typeof memberDiscountPct>[0]> = {}) => ({ discountEligible: true, memberDiscountPct: null, rxRequired: false, ...o });

test('standard rate applies when nothing more specific is set', () => {
  assert.equal(memberDiscountPct(item(), null, rules), 10);
  assert.equal(discountSource(item(), null), 'standard');
});

test('a category rate overrides the standard one, a product rate overrides both', () => {
  assert.equal(memberDiscountPct(item(), 15, rules), 15);
  assert.equal(memberDiscountPct(item(), 0, rules), 0);
  assert.equal(memberDiscountPct(item({ memberDiscountPct: 20 }), 15, rules), 20);
  assert.equal(memberDiscountPct(item({ memberDiscountPct: 2.5 }), null, rules), 2.5);
  assert.equal(discountSource(item(), 15), 'category');
  assert.equal(discountSource(item({ memberDiscountPct: 20 }), 15), 'product');
});

test('"no member discount" on the product beats everything', () => {
  assert.equal(memberDiscountPct(item({ discountEligible: false, memberDiscountPct: 20 }), 15, rules), 0);
  assert.equal(discountSource(item({ discountEligible: false }), 15), 'none');
});

test('prescription medicines: no discount unless allowed, but a product rate set on purpose still counts', () => {
  assert.equal(memberDiscountPct(item({ rxRequired: true }), 15, rules), 0);
  assert.equal(memberDiscountPct(item({ rxRequired: true }), 15, { ...rules, onRx: true }), 15);
  assert.equal(memberDiscountPct(item({ rxRequired: true, memberDiscountPct: 5 }), null, rules), 5);
});

test('database numbers arrive as strings', () => {
  assert.equal(memberDiscountPct(item({ memberDiscountPct: '7.50' }), '12.00', { standardPct: '10.00', onRx: false }), 7.5);
  assert.equal(memberDiscountPct(item(), '12.00', { standardPct: '10.00', onRx: false }), 12);
});
