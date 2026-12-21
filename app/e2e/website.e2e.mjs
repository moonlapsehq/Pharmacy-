// The website build from the dashboard: catalog feed → build.mjs → the pages customers see.
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { BASE as B, ROOT, FIXTURES as FX, OWNER_EMAIL, check, password, launch, createOwner, join, toast, run } from './helpers.mjs';
import { seedPost, close as closeDb } from './db.mjs';

const W = 'http://127.0.0.1:4178';
const SHOTS = path.join(ROOT, '.superpowers', 'sdd', 'blog-build-plan', 'shots');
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

  // Blog: two live posts (one with content the editor would never allow), one scheduled, one draft.
  const day = 86400000;
  const t = (text, marks) => ({ type: 'text', text, ...(marks ? { marks } : {}) });
  const para = (...content) => ({ type: 'paragraph', content });
  await seedPost({
    slug: 'e2e-winter-skin-care', title: 'E2E Winter skin care', excerpt: 'Simple steps for dry winter skin.', labels: ['Skin care', 'Winter'],
    reviewer_name: 'E2E Pharmacist', publish_at: new Date(Date.now() - 2 * day), first_published_at: new Date(Date.now() - 2 * day),
    body: { type: 'doc', content: [
      { type: 'heading', attrs: { level: 2 }, content: [t('Why skin dries')] },
      para(t('See '), t('WHO', [{ type: 'link', attrs: { href: 'https://www.who.int', target: '_blank' } }]), t(' and '), t('this', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]), t('.')),
      { type: 'script', content: [t('alert(2)')] },
      para(t('<img src=x onerror=alert(3)>')),
      { type: 'youtube', attrs: { src: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' } },
      { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableHeader', content: [para(t('Step'))] }] }, { type: 'tableRow', content: [{ type: 'tableCell', content: [para(t('Moisturise'))] }] }] },
    ] },
  });
  await seedPost({ slug: 'e2e-fever-in-children', title: 'E2E Fever in children', labels: ['Children'], publish_at: new Date(Date.now() - day), first_published_at: new Date(Date.now() - day), body: { type: 'doc', content: [para(t('Keep them drinking water.'))] } });
  await seedPost({ slug: 'e2e-coming-soon', title: 'E2E Coming soon', publish_at: new Date(Date.now() + day), body: { type: 'doc', content: [para(t('Later.'))] } });
  await seedPost({ slug: 'e2e-just-a-draft', title: 'E2E Just a draft', status: 'draft', body: { type: 'doc', content: [para(t('Not yet.'))] } });

  // Scheduler: due posts exist since the last publish, but publishing isn't connected here.
  const cron = (tok) => fetch(B + '/api/publish/scheduled', { method: 'POST', headers: tok ? { authorization: `Bearer ${tok}` } : {} });
  check('scheduler: no token -> 401', (await cron()).status === 401 && (await cron('x'.repeat(43))).status === 401);
  const due = await cron(process.env.CRON_TOKEN);
  check('scheduler: due post, not connected -> 503', due.status === 503 && /not connected/.test((await due.json()).error));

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
  for (let i = 0; i < 50; i++) {
    if (await fetch(W + '/').then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  try {
    const w = await (await browser.newContext()).newPage();
    const errors = [];
    w.on('pageerror', (e) => errors.push(e.message));
    w.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await w.goto(W + '/');
    const slides = await w.locator('[data-slides] > article').count();
    check('home: offer slide uses the real on-offer product', (await w.locator('.slide-title').first().textContent()).includes('E2E Offer Thermometer, now Rs. 500'));
    check('home: slide dots match slides', (await w.locator('[data-dot]').count()) === slides, String(slides));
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

    // Old links (/product/?sku=) forward to the product's own, fully built page.
    await w.goto(W + '/product/?sku=E2E-ASK-1');
    await w.waitForURL(/\/product\/[a-z0-9-]+\/$/);
    check('old product link forwards to its own page', /\/product\/e2e-[a-z0-9-]+\/$/.test(w.url()), w.url());
    const built = await (await fetch(w.url())).text();
    check('product page is built with its content and Product data', /Ask the price on WhatsApp/.test(built) && /"@type":"Product"/.test(built));
    check('old product page is noindex', /noindex/.test(await (await fetch(W + '/product/')).text()));
    const pdp = await w.locator('#product-detail-root').textContent();
    check('product page without price: WhatsApp, no cart', /Ask the price on WhatsApp/.test(pdp) && !(await w.locator('#product-detail-root [data-add-sku]').count()));
    check('product page hides empty notes', !/Usage Guidance|Storage:/.test(pdp));
    await w.goto(W + '/product/?sku=NOPE-1');
    check('unknown SKU: not listed message', /not listed right now/.test(await w.locator('#product-detail-root').textContent()));

    await w.goto(W + '/product/?sku=E2E-OFFER-1');
    await w.waitForURL(/\/product\/[a-z0-9-]+\/$/);
    await w.dblclick('#product-detail-root [data-add-sku]');
    const added = await w.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((x) => /cart/i.test(x))) || '[]').find((i) => i.sku === 'E2E-OFFER-1')?.qty);
    check('double click adds the item once', added === 1, String(added));
    await w.evaluate(() => {
      const k = Object.keys(localStorage).find((x) => /cart/i.test(x));
      const c = JSON.parse(localStorage.getItem(k));
      c.push({ sku: 'E2E-ASK-1', qty: 1 });
      localStorage.setItem(k, JSON.stringify(c));
    });
    await w.goto(W + '/cart/');
    const cart = await w.locator('#cart-page-root').textContent();
    check('cart keeps priced item, drops price-less one', cart.includes('E2E Offer Thermometer') && !cart.includes('E2E Ask Price Gauze'));

    // --- Blog on the website ---
    check('feed: only live posts, newest first, no staff ids', JSON.stringify(data.posts.map((x) => x.slug)) === '["e2e-fever-in-children","e2e-winter-skin-care"]' && !JSON.stringify(data.posts).includes('author'), JSON.stringify(data.posts.map((x) => x.slug)));
    check('build: no page for scheduled or draft posts', !fs.existsSync(path.join(ROOT, 'dist/blog/e2e-coming-soon')) && !fs.existsSync(path.join(ROOT, 'dist/blog/e2e-just-a-draft')));
    await w.goto(W + '/');
    check('home: From our blog with both posts', (await w.locator('#blog .post-card').count()) === 2 && /From our blog/.test(await w.locator('#blog').textContent()));
    check('menu: Blog link', (await w.locator('.top-nav a[href="/blog/"]').count()) === 1);
    await w.goto(W + '/blog/');
    await w.screenshot({ path: path.join(SHOTS, 'site-blog-1280.png'), fullPage: true });
    check('blog page lists both posts', (await w.locator('[data-blog-list] .post-card:visible').count()) === 2);
    await w.goto(W + '/blog/?label=Winter');
    const visible = await w.locator('[data-blog-list] .post-card:visible .post-card-title').allTextContents();
    check('label filter shows matching posts only', JSON.stringify(visible) === '["E2E Winter skin care"]', JSON.stringify(visible));
    check('label filter marks its chip', (await w.locator('[data-blog-filter] [aria-current="page"]').textContent()) === 'Winter');
    await w.goto(W + '/blog/e2e-winter-skin-care/');
    const body = await w.locator('.post-body').innerHTML();
    check('post: title and reviewer line', (await w.locator('h1').textContent()) === 'E2E Winter skin care' && /Reviewed by E2E Pharmacist, pharmacist/.test(await w.locator('.post-head').textContent()));
    const unsafe = await w.locator('.post-body').evaluate((el) => ({
      scripts: el.querySelectorAll('script, img').length,
      handlers: [...el.querySelectorAll('*')].flatMap((n) => [...n.attributes].map((a) => a.name)).filter((a) => a.startsWith('on')).length,
      jsLinks: [...el.querySelectorAll('a')].filter((a) => !/^https:/.test(a.href)).length,
      escaped: el.textContent.includes('<img src=x onerror=alert(3)>'),
    }));
    check('post: unsafe content not rendered (shown as plain text at most)', JSON.stringify(unsafe) === '{"scripts":0,"handlers":0,"jsLinks":0,"escaped":true}', JSON.stringify(unsafe));
    check('post: safe link, video and table kept', body.includes('href="https://www.who.int"') && body.includes('youtube-nocookie.com/embed/dQw4w9WgXcQ') && (await w.locator('.post-body table th').textContent()) === 'Step');
    check('post: share and search details', (await w.getAttribute('meta[property="og:type"]', 'content')) === 'article' && (await w.getAttribute('meta[name="description"]', 'content')) === 'Simple steps for dry winter skin.');
    const ld = (await w.locator('script[type="application/ld+json"]').allTextContents()).map((x) => JSON.parse(x)).find((x) => x['@type'] === 'BlogPosting');
    check('post: BlogPosting data', ld?.headline === 'E2E Winter skin care' && ld.author?.name === 'Jaimini Pharmacy', JSON.stringify(ld));
    const ask = await w.locator('.post-ask').getAttribute('href');
    check('post: ask the pharmacist on WhatsApp', ask.startsWith('https://wa.me/') && decodeURIComponent(ask).includes('E2E Winter skin care'));
    await w.screenshot({ path: path.join(SHOTS, 'site-post-1280.png'), fullPage: true });
    check('post: health disclaimer', /not a replacement for advice from your doctor or pharmacist/.test(await w.locator('.post-note').textContent()));
    const sitemap = fs.readFileSync(path.join(ROOT, 'dist/sitemap.xml'), 'utf8');
    check('sitemap: posts with dates', /\/blog\/e2e-winter-skin-care\/<\/loc><lastmod>\d{4}-\d\d-\d\d<\/lastmod>/.test(sitemap));
    const rss = fs.readFileSync(path.join(ROOT, 'dist/blog/feed.xml'), 'utf8');
    check('RSS feed lists both posts', (rss.match(/<item>/g) || []).length === 2);
    await w.setViewportSize({ width: 390, height: 844 });
    await w.goto(W + '/blog/e2e-winter-skin-care/');
    await w.screenshot({ path: path.join(SHOTS, 'site-post-390.png'), fullPage: true });
    await w.goto(W + '/');
    await w.locator('#blog').screenshot({ path: path.join(SHOTS, 'site-home-blog-390.png') });
    await w.goto(W + '/blog/e2e-winter-skin-care/');
    check('post fits a phone screen', await w.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    check('no browser errors on website', errors.length === 0, errors.join(' | '));
  } finally {
    server.kill();
    build({ CATALOG_URL: '' }); // put the local site back as it was (no dashboard: an empty shop)
  }
  await browser.close();
  await closeDb();
});
