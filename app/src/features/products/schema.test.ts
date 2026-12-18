import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_PRODUCT, ProductInput, ProductListQuery, productListHref, productSlug, productValues, toFormValues } from './schema';

const base = { ...EMPTY_PRODUCT, sku: 'JP-001', name: 'Digital Thermometer', categoryId: '7d3f1c2e-8a4b-4c5d-9e6f-1a2b3c4d5e6f', price: null, mrp: null };

test('prices accept Rs, commas and decimals; empty means "ask on WhatsApp"', () => {
  assert.equal(ProductInput.parse({ ...base, price: 'Rs. 1,200' }).price, '1200');
  assert.equal(ProductInput.parse({ ...base, price: '12.50' }).price, '12.50');
  assert.equal(ProductInput.parse({ ...base, price: '' }).price, null);
  assert.equal(ProductInput.safeParse({ ...base, price: 'ten' }).success, false);
  assert.equal(ProductInput.safeParse({ ...base, price: '1.234' }).success, false);
});

test('MRP may not be lower than the selling price', () => {
  const r = ProductInput.safeParse({ ...base, price: '700', mrp: '650' });
  assert.equal(r.success, false);
  assert.deepEqual(r.error?.issues[0].path, ['mrp']);
  assert.equal(ProductInput.safeParse({ ...base, price: '650', mrp: '700' }).success, true);
});

test('SKU allows only letters, numbers, dots, dashes and underscores', () => {
  assert.equal(ProductInput.safeParse({ ...base, sku: 'JP 001' }).success, false);
  assert.equal(ProductInput.safeParse({ ...base, sku: '<script>' }).success, false);
});

test('empty text fields are stored as null, and the slug comes from name + SKU', () => {
  const v = productValues(ProductInput.parse({ ...base, brand: '  ', usage: 'Twice a day' }));
  assert.equal(v.brand, null);
  assert.equal(v.usage, 'Twice a day');
  assert.equal(v.slug, 'digital-thermometer-jp-001');
  assert.equal(productSlug('Vitamin C 500mg!', 'VC.500'), 'vitamin-c-500mg-vc-500');
});

test('form values turn database nulls into empty strings', () => {
  const f = toFormValues({ ...EMPTY_PRODUCT, sku: 'A', name: 'B', categoryId: 'c', brand: null, price: null, mrp: '10', shortDesc: null, usage: null, storage: null, complianceNote: null, pack: null });
  assert.equal(f.brand, '');
  assert.equal(f.price, '');
  assert.equal(f.mrp, '10');
});

test('list filters from the URL fall back to safe defaults', () => {
  const q = ProductListQuery.parse({ status: 'nonsense', page: '-3', category: 'not-a-uuid' });
  assert.equal(q.status, 'all');
  assert.equal(q.page, 1);
  assert.equal(q.category, undefined);
  assert.equal(productListHref({ q: 'para', status: 'all', page: 1 }), '/products?q=para');
  assert.equal(productListHref({ status: 'no-photo', page: 3 }), '/products?status=no-photo&page=3');
});
