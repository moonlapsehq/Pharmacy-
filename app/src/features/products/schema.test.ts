import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_PRODUCT, ProductInput, ProductListQuery, productListHref, productSlug, productValues, sizeFromForm, sizesFromCell, sizesToCell, sizeToForm, toFormValues } from './schema';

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
  const f = toFormValues({ ...EMPTY_PRODUCT, sku: 'A', name: 'B', categoryId: 'c', brand: null, price: null, mrp: '10', shortDesc: null, usage: null, storage: null, complianceNote: null, pack: null, sizes: [{ label: 'M', price: null }, { label: 'L', price: 450 }] });
  assert.deepEqual(f.sizes, [{ label: 'M', price: '', special: '' }, { label: 'L', price: '450', special: '' }]);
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

test('member discount on a product: empty = standard, 0–100 with up to 2 decimals', () => {
  assert.equal(ProductInput.parse({ ...base, memberDiscountPct: '' }).memberDiscountPct, null);
  assert.equal(ProductInput.parse({ ...base, memberDiscountPct: '12.5' }).memberDiscountPct, '12.5');
  assert.equal(ProductInput.parse({ ...base, memberDiscountPct: '15%' }).memberDiscountPct, '15');
  assert.equal(ProductInput.parse({ ...base, memberDiscountPct: 0 }).memberDiscountPct, '0');
  for (const bad of ['101', '-1', 'ten', '1.234']) assert.equal(ProductInput.safeParse({ ...base, memberDiscountPct: bad }).success, false, bad);
  assert.equal(ProductInput.parse({ ...base, discountEligible: false, memberDiscountPct: '20' }).memberDiscountPct, null, '"no discount" clears a custom %');
});

const CAT = '7d3f1c2e-8a4b-4c5d-9e6f-1a2b3c4d5e6f';
const SUB = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';

test('product list: subcategory, price range, marks, sorting and page size come from the URL', () => {
  const q = ProductListQuery.parse({ category: CAT, sub: SUB, min: '100', max: '500', flag: 'featured', sort: 'price', size: '100', page: '5000' });
  assert.deepEqual(
    { sub: q.sub, min: q.min, max: q.max, flag: q.flag, sort: q.sort, size: q.size, page: q.page },
    { sub: SUB, min: 100, max: 500, flag: 'featured', sort: 'price', size: 100, page: 5000 }
  );
  const bad = ProductListQuery.parse({ sub: 'x', min: '-5', max: 'lots', flag: 'nope', sort: 'random', size: '7', page: '0' });
  assert.deepEqual({ sub: bad.sub, min: bad.min, max: bad.max, flag: bad.flag, sort: bad.sort, size: bad.size, page: bad.page }, { sub: undefined, min: undefined, max: undefined, flag: undefined, sort: 'recent', size: 50, page: 1 });
  const swapped = ProductListQuery.parse({ min: '900', max: '100' });
  assert.deepEqual([swapped.min, swapped.max], [100, 900], 'a reversed range is turned around');
});

test('product list links keep every filter and leave out defaults', () => {
  const q = ProductListQuery.parse({ q: 'mask', category: CAT, sub: SUB, min: '10', max: '99', flag: 'offer', sort: 'name', size: '25', page: '3' });
  const href = productListHref(q);
  assert.deepEqual(ProductListQuery.parse(Object.fromEntries(new URL(href, 'http://x').searchParams)), q);
  assert.equal(productListHref(ProductListQuery.parse({})), '/products');
});

test('an empty filter form (blank price boxes, "Anything") filters nothing', () => {
  const q = ProductListQuery.parse({ q: '', category: '', sub: '', min: '', max: '', flag: '', status: 'all', sort: 'recent', size: '50' });
  assert.deepEqual([q.min, q.max, q.flag, q.sub, q.category], [undefined, undefined, undefined, undefined, undefined]);
  assert.equal(productListHref(q), '/products');
});

test('long descriptions and how-to-use text are accepted (only a 20,000 character safety cap)', () => {
  const long = 'Apply a thin layer twice a day. '.repeat(400); // about 12,800 characters
  const r = ProductInput.parse({ ...base, shortDesc: long, usage: long });
  assert.equal(r.shortDesc, long.trim());
  assert.equal(r.usage, long.trim());
  assert.equal(ProductInput.safeParse({ ...base, shortDesc: 'x'.repeat(20001) }).success, false);
});

test('sizes: names required and unique, own price optional, saved as numbers', () => {
  const v = productValues(ProductInput.parse({ ...base, sizes: [{ label: ' S ', price: null }, { label: 'L', price: 'Rs 1,200' }] }));
  assert.deepEqual(v.sizes, [{ label: 'S', price: null, mrp: null }, { label: 'L', price: 1200, mrp: null }]);
  assert.deepEqual(productValues(ProductInput.parse(base)).sizes, []);
  assert.equal(ProductInput.safeParse({ ...base, sizes: [{ label: 'M', price: null }, { label: 'm', price: null }] }).success, false);
  assert.equal(ProductInput.safeParse({ ...base, sizes: [{ label: '', price: null }] }).success, false);
  assert.equal(ProductInput.safeParse({ ...base, sizes: [{ label: 'M', price: 'ten' }] }).success, false);
});

test('sizes: an own MRP is optional, needs an own price and is not below it; old sizes without MRP still pass', () => {
  const v = productValues(ProductInput.parse({ ...base, sizes: [{ label: 'XL', price: '1,050', mrp: 'Rs 1,100' }, { label: 'S', price: '950', mrp: '' }, { label: 'L', price: null }] }));
  assert.deepEqual(v.sizes, [{ label: 'XL', price: 1050, mrp: 1100 }, { label: 'S', price: 950, mrp: null }, { label: 'L', price: null, mrp: null }]);
  const err = (sizes: unknown) => ProductInput.safeParse({ ...base, sizes }).error?.issues[0]?.message ?? '';
  assert.match(err([{ label: 'M', price: null, mrp: '500' }]), /no price of its own/);
  assert.match(err([{ label: 'M', price: '500', mrp: '450' }]), /special price of size "M" must be the same as or lower/);
  assert.equal(err([{ label: 'M', price: '500', mrp: '500' }]), '');
  const f = toFormValues({ ...EMPTY_PRODUCT, sku: 'A', name: 'B', categoryId: 'c', brand: null, price: null, mrp: null, shortDesc: null, usage: null, storage: null, complianceNote: null, pack: null, sizes: [{ label: 'XL', price: 1050, mrp: 1100 }, { label: 'L', price: 450 }] });
  assert.deepEqual(f.sizes, [{ label: 'XL', price: '1100', special: '1050' }, { label: 'L', price: '450', special: '' }]);
  // The form in the client's words, back to what is stored: Price only = what they pay; with a Special price, Price is crossed out.
  assert.deepEqual(f.sizes.map(sizeFromForm), [{ label: 'XL', price: '1050', mrp: '1100' }, { label: 'L', price: '450', mrp: null }]);
  assert.deepEqual(sizeFromForm({ label: 'S', price: '', special: '' }), { label: 'S', price: null, mrp: null });
  assert.deepEqual(sizeFromForm({ label: 'S', price: '', special: '900' }), { label: 'S', price: '900', mrp: null });
  assert.deepEqual(sizeToForm({ label: 'S', price: null, mrp: null }), { label: 'S', price: '', special: '' });
});

test('Excel sizes cell: selling price after =, MRP after /, old cells still read', () => {
  const list = [{ label: 'S', price: null }, { label: 'L', price: 450, mrp: null }, { label: 'XL', price: 1050, mrp: 1100 }];
  assert.equal(sizesToCell(list), 'S; L=450; XL=1050/1100');
  assert.deepEqual(sizesFromCell('S; L=450; XL=1,050/1,100'), [{ label: 'S', price: null, mrp: null }, { label: 'L', price: '450', mrp: null }, { label: 'XL', price: '1,050', mrp: '1,100' }]);
  const back = productValues(ProductInput.parse({ ...base, sizes: sizesFromCell(sizesToCell(list)) }));
  assert.deepEqual(back.sizes, [{ label: 'S', price: null, mrp: null }, { label: 'L', price: 450, mrp: null }, { label: 'XL', price: 1050, mrp: 1100 }]);
  assert.equal(ProductInput.safeParse({ ...base, sizes: [{ label: 'A;B', price: null }] }).success, false);
  assert.equal(ProductInput.safeParse({ ...base, sizes: Array.from({ length: 21 }, (_, i) => ({ label: `S${i}`, price: null })) }).success, false);
});

test('Excel sizes column: "S; M; L=450" both ways', () => {
  assert.deepEqual(sizesFromCell('S; M ;L=450;;'), [{ label: 'S', price: null, mrp: null }, { label: 'M', price: null, mrp: null }, { label: 'L', price: '450', mrp: null }]);
  assert.equal(sizesToCell([{ label: 'S', price: null }, { label: 'L', price: 450 }]), 'S; L=450');
  assert.deepEqual(sizesFromCell(''), []);
  const back = productValues(ProductInput.parse({ ...base, sizes: sizesFromCell(sizesToCell([{ label: '100 ml', price: null }, { label: '200 ml', price: 12.5 }])) })).sizes;
  assert.deepEqual(back, [{ label: '100 ml', price: null, mrp: null }, { label: '200 ml', price: 12.5, mrp: null }]);
});
