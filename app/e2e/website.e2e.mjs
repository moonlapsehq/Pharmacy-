// The website build from the dashboard: catalog feed → build.mjs → the pages customers see.
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { BASE as B, ROOT, FIXTURES as FX, OWNER_EMAIL, check, password, launch, createOwner, join, toast, run } from './helpers.mjs';

const W = 'http://127.0.0.1:4178';
const TOKEN = process.env.CATALOG_TOKEN;
const feed = (tok) => fetch(B + '/api/catalog', tok === undefined ? {} : { headers: { authorization: `Bearer ${tok}` } });
const build = (env) => spawnSync('node', ['build.mjs'], { cwd: ROOT, env: { ...process.env, ...env }, encoding: 'utf8' });

run(async () => {
  if (!TOKEN) throw new Error('CATALOG_TOKEN is not set');
  check('feed: no token -> 401', (await feed()).status === 401);
  check('feed: wrong token -> 401', (await feed('x'.repeat(TOKEN.length))).status === 401);

  // Seed through the dashboard: 3 products (one hidden), one photo.
  const browser = await launch();
  const p = await (await browser.newContext()).newPage();
  await join(p, createOwner(), OWNER_EMAIL, password());
  await p.goto(B + '/products/import');
  await p.setInputFiles('input[aria-label="Product file"]', FX + 'catalog.csv');
  await p.click('text=Check file');
  await p.getByRole('button', { name: /^Import 3/ }).click();
  await toast(p, /added/);
  await p.waitForLoadState('networkidle');
  await p.goto(B + '/products?q=E2E-OFFER-1');
  await p.getByRole('link', { name: 'E2E Offer Thermometer' }).click();
  await p.waitForURL(/\/products\/[0-9a-f-]{36}$/);
  await p.goto(p.url() + '/photos');
  await p.setInputFiles('#photos', FX + 'good.jpg');
  await p.getByText('Main photo', { exact: true }).waitFor({ timeout: 30000 });

  await p.goto(B + '/');
  const card = await p.locator('section', { hasText: 'Publish changes' }).first().textContent();
  check('publish card: changes waiting, not connected', /not on the website yet/.test(card) && /not connected/.test(card), card);
  check('publish button disabled when not connected', await p.getByRole('button', { name: 'Publish changes' }).isDisabled());

  const res = await feed(TOKEN);
  const data = await res.json();
  const skus = data.products.map((x) => x.sku).filter((s) => s.startsWith('E2E-')).sort();
  check('feed: only published products', JSON.stringify(skus) === JSON.stringify(['E2E-ASK-1', 'E2E-OFFER-1']), JSON.stringify(skus));
  const offer = data.products.find((x) => x.sku === 'E2E-OFFER-1');
  check('feed: photo URLs + numbers', /^https:\/\/.+-600\.webp$/.test(offer.images[0]?.small) && offer.price === 500 && offer.mrp === 650, JSON.stringify(offer));
  check('feed: no internal fields', !('id' in offer) && !('published' in offer) && !('archivedAt' in offer) && !JSON.stringify(data).includes('jaimini-incoming'));
  check('feed: no-store', res.headers.get('cache-control') === 'no-store');

  const env = { CATALOG_URL: B + '/api/catalog', CATALOG_TOKEN: TOKEN };
  const bad = build({ ...env, CATALOG_TOKEN: 'wrong-token' });
  check('build stops on a bad token', bad.status !== 0 && /401/.test(bad.stderr), bad.stderr.slice(0, 200));
  const good = build(env);
  check('build from dashboard feed', good.status === 0 && /from dashboard/.test(good.stdout), good.stdout + good.stderr);

  const server = spawn('python3', ['-m', 'http.server', '4178', '--bind', '127.0.0.1', '--directory', path.join(ROOT, 'dist')], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  try {
    const w = await (await browser.newContext()).newPage();
    const errors = [];
    w.on('pageerror', (e) => errors.push(e.message));
    w.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await w.goto(W + '/');
    const slides = await w.locator('[data-slides] > article').count();
    check('home: offer slide uses the real on-offer product', (await w.locator('.slide-title').first().textContent()).includes('E2E Offer Thermometer, now Rs. 500'));
    check('home: slide dots match slides', (await w.locator('[data-dot]').count()) === slides, String(slides));
    check('home: no sample nebulizer', !(await w.content()).includes('Portable Nebulizer'));
    const askCard = w.locator('.prod-card[data-sku="E2E-ASK-1"]').first();
    await askCard.waitFor();
    check('card without price says Ask the price', /Ask the price/.test(await askCard.textContent()));
    const href = await askCard.locator('a.btn-add-cart').getAttribute('href');
    check('ask link opens WhatsApp with SKU', href.startsWith('https://wa.me/') && decodeURIComponent(href).includes('E2E-ASK-1'), href);
    check('card without photo shows plain tile', (await askCard.locator('.no-photo').count()) === 1);
    const img = w.locator('.prod-card[data-sku="E2E-OFFER-1"] img').first();
    await img.waitFor();
    check('product photo loads from storage', await img.evaluate((i) => new Promise((r) => (i.complete ? r(i.naturalWidth > 0) : ((i.onload = () => r(true)), (i.onerror = () => r(false)))))));

    await w.goto(W + '/shop/');
    check('shop hides unpublished product', !(await w.content()).includes('E2E Hidden Cream'));

    await w.goto(W + '/product/?sku=E2E-ASK-1');
    const pdp = await w.locator('#product-detail-root').textContent();
    check('product page without price: WhatsApp, no cart', /Ask the price on WhatsApp/.test(pdp) && !(await w.locator('#product-detail-root [data-add-sku]').count()));
    check('product page hides empty notes', !/Usage Guidance|Storage:/.test(pdp));
    await w.goto(W + '/product/?sku=NOPE-1');
    check('unknown SKU: not listed message', /not listed right now/.test(await w.locator('#product-detail-root').textContent()));

    await w.goto(W + '/product/?sku=E2E-OFFER-1');
    await w.click('#product-detail-root [data-add-sku]');
    await w.evaluate(() => {
      const k = Object.keys(localStorage).find((x) => /cart/i.test(x));
      const c = JSON.parse(localStorage.getItem(k));
      c.push({ sku: 'E2E-ASK-1', qty: 1 });
      localStorage.setItem(k, JSON.stringify(c));
    });
    await w.goto(W + '/cart/');
    const cart = await w.locator('#cart-page-root').textContent();
    check('cart keeps priced item, drops price-less one', cart.includes('E2E Offer Thermometer') && !cart.includes('E2E Ask Price Gauze'));
    check('no browser errors on website', errors.length === 0, errors.join(' | '));
  } finally {
    server.kill();
    build({ CATALOG_URL: '' }); // put the local site back on the sample catalog
  }
  await browser.close();
});
