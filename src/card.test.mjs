import test from 'node:test';
import assert from 'node:assert/strict';
import { productCard, productDetail } from './card.js';

const P = { sku: 'A-1', slug: 'cream-a-1', name: 'Cream', brand: 'X', pack: '1 jar', category: 'skin-care', price: 100, mrp: null, discountEligible: true, sizes: [] };

test('an out of stock product says so and has no way to add it to the cart', () => {
  for (const p of [P, { ...P, sizes: [{ label: 'S', price: null }, { label: 'L', price: 150 }] }]) {
    const card = productCard({ ...p, outOfStock: true }, { qty: 2 });
    const page = productDetail({ ...p, outOfStock: true });
    for (const html of [card, page]) {
      assert.match(html, /Out of stock/);
      assert.doesNotMatch(html, /data-add-sku|data-cart-step|data-card-step|Choose size|data-size-pick/);
    }
    assert.match(page, /Ask on WhatsApp/);
  }
});

test('a product in stock can still be added', () => {
  for (const html of [productCard(P), productDetail(P)]) {
    assert.match(html, /data-add-sku="A-1"/);
    assert.doesNotMatch(html, /Out of stock/);
  }
});
