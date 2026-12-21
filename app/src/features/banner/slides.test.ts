import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BANNER_LINK } from './slides';

test('banner links: only pages of the site, a product or WhatsApp', () => {
  for (const ok of ['', '/shop/', '/shop/?cat=surgical-products', '/', 'whatsapp', 'product:NEB-PORTABLE-01']) assert.ok(BANNER_LINK.test(ok), ok);
  for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '/shop/"><script>', 'product:', 'product:a b', 'WhatsApp', ' /shop/']) assert.ok(!BANNER_LINK.test(bad), bad);
});
