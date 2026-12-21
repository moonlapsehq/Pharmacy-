// Home banner: the owner puts a photo on one screen in the dashboard, Publish builds it into the website,
// and the other screens keep the site's own design. KEEP_BANNER=1 leaves the photo in place at the end.
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { BASE as B, ROOT, FIXTURES as FX, OWNER_EMAIL, check, password, launch, createOwner, toast, confirm, run } from './helpers.mjs';

const W = 'http://127.0.0.1:4178';
const TOKEN = process.env.CATALOG_TOKEN;
const SHOTS = process.env.E2E_SHOTS; // optional folder for screenshots
const feed = () => fetch(B + '/api/catalog', { headers: { authorization: `Bearer ${TOKEN}` } }).then((r) => r.json());
const offerIn = async () => (await feed()).banner?.find((x) => x.slot === 'offer');
// Photo storage accepts uploads only from the dashboard's real address. E2E_PAGE_ORIGIN (e.g. https://admin.jaiminipharmacy.com)
// makes the test browser show the local dashboard under that address: every request to it is answered by E2E_BASE_URL,
// so the real dashboard is never contacted. Start the local dashboard with BETTER_AUTH_URL set to the same address.
const PAGE = process.env.E2E_PAGE_ORIGIN || B;
async function dashboardContext(browser, opts) {
  const ctx = await browser.newContext(opts);
  if (PAGE !== B) {
    const host = new URL(PAGE).host;
    await ctx.route(`${PAGE}/**`, async (route) => {
      const req = route.request();
      const response = await route.fetch({ url: B + req.url().slice(PAGE.length), headers: { ...req.headers(), 'x-forwarded-host': host, 'x-forwarded-proto': 'https' } });
      await route.fulfill({ response });
    });
  }
  return ctx;
}

run(async () => {
  if (!TOKEN) throw new Error('CATALOG_TOKEN is not set');
  const browser = await launch();
  const p = await (await dashboardContext(browser, { viewport: { width: 1360, height: 900 } })).newPage();
  const pw = password();
  await p.goto(createOwner());
  await p.fill('#password', pw);
  await p.fill('#confirm', pw);
  await p.click('button[type=submit]');
  await p.waitForURL('**/login?note=invited');
  await p.fill('#email', OWNER_EMAIL);
  await p.fill('#password', pw);
  await p.click('button[type=submit]');
  await p.waitForURL(PAGE + '/');

  await p.goto(PAGE + '/banner');
  const card = p.locator('[data-slot="card"]', { hasText: 'Screen 1 · Offer' });
  check('banner page: 4 screens in slide order', (await p.getByText(/^Screen \d · /).allTextContents()).join('|') === 'Screen 1 · Offer|Screen 2 · Prescriptions|Screen 3 · Surgical products|Screen 4 · Members');
  if (await card.getByText('Shows our design').count()) check('banner page: no photo means our design', true);
  check('phone photo waits for the computer photo', !(await card.getByText('Shows our design').count()) || (await card.locator('#offer-phone ~ div button').first().isDisabled()));

  // Wrong files are refused with a reason.
  await card.locator('#offer-wide').setInputFiles(FX + 'good.jpg');
  check('too-small photo refused', await toast(p, /needs at least 1200 × 400/));
  await card.locator('#offer-wide').setInputFiles(FX + 'fake.jpg');
  check('fake image refused', await toast(p, /damaged or not a real image|JPG, PNG or WebP/));

  // Computer photo: stored, but not shown until it is described.
  await card.locator('#offer-wide').setInputFiles(FX + 'banner-wide.jpg');
  check('wide photo uploads', await toast(p, /Photo added/));
  // A description saved earlier stays when photos are removed; without one the photo waits for it.
  await card.getByText(/Describe the photo to show it|Shows your photo/).waitFor();
  if (await card.getByText('Describe the photo to show it').count()) check('feed: no offer photo until it is described', !(await offerIn()));

  // Description and link. A wrong SKU is caught; then the first priced product.
  const sku = (await feed()).products.find((x) => x.price != null)?.sku;
  await card.getByLabel('What the photo shows').fill('Portable nebulizer machine with masks and accessories, offer price Rs 700, MRP Rs 850');
  await card.getByLabel('Tapping the photo opens').selectOption('product');
  await card.getByLabel('Product SKU').fill('NOPE-NOT-A-SKU');
  await card.getByRole('button', { name: /Save/ }).click();
  check('unknown SKU refused', /No product has that SKU/.test(await card.locator('[role=alert]').textContent({ timeout: 15000 })));
  await card.getByLabel('Product SKU').fill(sku);
  await card.getByRole('button', { name: /Save/ }).dblclick();
  check('details saved', await toast(p, /^Saved/));
  await card.getByText('Shows your photo').waitFor();

  await card.locator('#offer-phone').setInputFiles(FX + 'banner-phone.jpg');
  check('phone photo uploads', await toast(p, /Photo added/));
  await p.waitForLoadState('networkidle');

  // The feed sends only this screen, with working photo addresses.
  const data = await feed();
  const offer = data.banner.find((x) => x.slot === 'offer');
  check('feed: offer screen with both photos and the product link', !!offer?.wide?.src2x && !!offer?.phone?.src && offer.link === `product:${sku}`, JSON.stringify(offer));
  check('feed: other screens keep the design', !data.banner.some((x) => x.slot === 'rx'));
  const got = await Promise.all([offer.wide.src, offer.wide.src2x, offer.phone.src].map((u) => fetch(u).then((r) => `${r.status} ${r.headers.get('content-type')}`)));
  check('photos are served as WebP', got.every((g) => g === '200 image/webp'), got.join(', '));
  check('2× photo is the full 2400 px', offer.wide.width === 2400 && offer.wide.height === 1000, `${offer.wide.width}×${offer.wide.height}`);

  // Activity log in words.
  await p.goto(PAGE + '/activity?area=banner');
  check('activity log: banner change in words', /Home banner screen "Offer": (added a|replaced the) computer photo/.test(await p.locator('main').textContent()));

  // Build the website from this feed and look at the home page.
  const b = spawnSync('node', ['build.mjs'], { cwd: ROOT, env: { ...process.env, CATALOG_URL: B + '/api/catalog', CATALOG_TOKEN: TOKEN }, encoding: 'utf8' });
  check('website builds', b.status === 0, b.stderr.slice(-400));
  const server = spawn('python3', ['-m', 'http.server', '4178', '--bind', '127.0.0.1', '--directory', path.join(ROOT, 'dist')], { stdio: 'ignore' });
  try {
    for (let i = 0; i < 50 && !(await fetch(W + '/').then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 100));
    for (const [width, height, name] of [[1280, 800, 'desktop'], [768, 1000, 'tablet'], [375, 800, 'phone']]) {
      const w = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 })).newPage();
      await w.goto(W + '/', { waitUntil: 'networkidle' });
      const first = w.locator('.slide').first();
      const img = first.locator('img');
      const src = await img.evaluate((el) => el.complete && el.naturalWidth > 0 && el.currentSrc);
      if (name === 'desktop') {
        check('home: first screen is the photo', (await first.getAttribute('class')).includes('slide--photo'));
        check('home: photo has its description and loads first', (await img.getAttribute('alt')).startsWith('Portable nebulizer') && (await img.getAttribute('fetchpriority')) === 'high');
        check('home: photo opens the product page', /^\/product\/[a-z0-9-]+\/$/.test(await first.locator('a.slide-photo').getAttribute('href')));
        check('home: other 3 screens keep the design', (await w.locator('.slide--ink, .slide--ice, .slide--deep').count()) === 3 && (await w.locator('.slide').count()) === 4);
        check('desktop shows the 2× wide photo', src && src === offer.wide.src2x, String(src));
      }
      if (name === 'phone') check('phone shows the phone photo', src === offer.phone.src, String(src));
      const box = await first.boundingBox();
      check(`${name}: photo fills the screen`, await img.evaluate((el) => { const a = el.getBoundingClientRect(), s = el.closest('.slide').getBoundingClientRect(); return Math.abs(a.width - s.width) < 2 && Math.abs(a.height - s.height) < 2; }), JSON.stringify(box));
      if (SHOTS) await w.locator('.hero').screenshot({ path: path.join(SHOTS, `banner-${name}.png`) });
      await w.close();
    }
  } finally {
    server.kill();
  }

  if (!process.env.KEEP_BANNER) {
    await p.goto(PAGE + '/banner');
    for (const label of ['Remove the phone photo?', 'Remove the computer photo?']) {
      await card.getByRole('button', { name: /Remove/ }).last().click();
      await p.getByRole('dialog').getByText(label).waitFor();
      await confirm(p, 'Remove photo');
      await toast(p, /Photo removed/);
      await p.waitForLoadState('networkidle');
    }
    await card.getByText('Shows our design').waitFor();
    check('removing the photo brings the design back', !(await offerIn()));
  }
  await browser.close();
});
