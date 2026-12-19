// The catalog: products, photos, import/export, categories, permissions, activity log.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { BASE as B, FIXTURES as FX, OWNER_EMAIL, check, password, launch, watch, createOwner, join, toast, formError, confirm, run } from './helpers.mjs';

run(async () => {
  const browser = await launch();
  const errors = [];
  const ctx = await browser.newContext({ acceptDownloads: true });
  const owner = await ctx.newPage();
  watch(owner, 'owner', errors);
  await join(owner, createOwner(), OWNER_EMAIL, password());

  const anon = await (await browser.newContext()).newPage();
  for (const p of ['/products', '/products/export', '/categories']) {
    await anon.goto(B + p);
    check(`anonymous ${p} goes to login`, anon.url().endsWith('/login'), anon.url());
  }

  const tile = async (label) => Number((await owner.locator('a', { hasText: label }).locator('p.display').textContent()).trim());
  await owner.goto(B + '/');
  const baseNoPhoto = await tile('No photo');
  check('owner nav has Products + Categories', /Products[\s\S]*Categories/.test(await owner.locator('nav').first().textContent()));

  // Add a product: a rule is refused, then it saves and moves on to photos.
  await owner.goto(B + '/products/new');
  await owner.fill('#name', 'E2E Test Sunscreen');
  await owner.fill('#sku', 'E2E-SUN-1');
  await owner.selectOption('#categoryId', { label: 'Skin Care Products' });
  await owner.selectOption('#subcategoryId', { label: 'Sunscreens & Moisturizers' });
  await owner.fill('#price', '700');
  await owner.fill('#mrp', '650');
  await owner.click('form button[type=submit]');
  check('MRP below price refused', /MRP must be/.test(await formError(owner)));
  await owner.fill('#mrp', 'Rs 1,200');
  await owner.fill('#pack', '50 ml');
  await owner.click('form button[type=submit]');
  await owner.waitForURL(/\/products\/[0-9a-f-]{36}\/photos$/, { timeout: 20000 });
  const productUrl = owner.url().replace(/\/photos$/, '');
  check('new product opens on its Photos tab', (await owner.textContent('h1')) === 'E2E Test Sunscreen' && (await owner.locator('[aria-current=page]', { hasText: 'Photos' }).count()) === 1);
  await owner.getByRole('link', { name: 'Details', exact: true }).click();
  await owner.waitForURL(productUrl);
  check('Details tab: MRP "Rs 1,200" stored as 1200', (await owner.inputValue('#mrp')) === '1200.00', await owner.inputValue('#mrp'));

  await owner.goto(B + '/products/new');
  await owner.fill('#name', 'E2E Dup');
  await owner.fill('#sku', 'E2E-SUN-1');
  await owner.selectOption('#categoryId', { label: 'Skin Care Products' });
  await owner.click('form button[type=submit]');
  check('duplicate SKU refused', /already uses this SKU/.test(await formError(owner)));

  const missing = await owner.goto(B + '/products/not-a-product');
  check('unknown product id shows the 404 page', missing.status() === 404 && /Page not found/.test(await owner.textContent('main')));

  // Photos
  await owner.goto(productUrl + '/photos');
  const upload = async (file) => {
    await owner.setInputFiles('#photos', FX + file);
    await owner.getByRole('button', { name: 'Add photos' }).waitFor({ timeout: 60000 });
  };
  await upload('fake.jpg');
  check('fake image (text file) refused', await toast(owner, /not a real image|damaged|Only JPG/));
  await upload('bomb.png');
  check('100-megapixel "bomb" image refused', await toast(owner, /damaged|not a real image/));
  await upload('tiny.png');
  check('tiny image refused', await toast(owner, /too small/));
  await upload('good.jpg');
  await owner.getByText('Main photo', { exact: true }).waitFor({ timeout: 20000 });
  const imgSrc = await owner.locator('main li img').first().getAttribute('src');
  check('photo stored as resized WebP in public bucket', /\/object\/public\/jaimini-products\/[0-9a-f-]{36}\/[0-9a-f-]{36}-600\.webp$/.test(imgSrc), imgSrc);
  const big = Buffer.from(await (await fetch(imgSrc.replace('-600.webp', '-1200.webp'))).arrayBuffer());
  const meta = await sharp(big).metadata();
  check('stored photo is WebP without EXIF', meta.format === 'webp' && !meta.exif && !big.includes('SECRET-ARTIST'), JSON.stringify({ f: meta.format, exif: !!meta.exif }));
  check('photo not enlarged past original (900px)', meta.width === 900, String(meta.width));
  check('photo displays (CSP allows storage)', await owner.evaluate(() => [...document.querySelectorAll('main li img')].every((i) => i.complete && i.naturalWidth > 0)));
  check('Photos tab shows the count', /Photos\s*1/.test(await owner.locator('nav[aria-label="Product sections"]').textContent()));
  await upload('good.jpg');
  await owner.waitForFunction(() => document.querySelectorAll('main li img').length === 2, null, { timeout: 20000 });
  await owner.getByRole('button', { name: 'Make main' }).click();
  await owner.waitForFunction((s) => document.querySelector('main li img')?.getAttribute('src') !== s, imgSrc, { timeout: 20000 });
  check('make main reorders photos', true);
  await owner.getByRole('button', { name: 'Remove' }).first().click();
  await confirm(owner, 'Remove photo');
  await owner.waitForFunction(() => document.querySelectorAll('main li img').length === 1, null, { timeout: 20000 });
  check('remove photo (after confirming)', true);
  const incoming = await fetch(imgSrc.replace('/object/public/jaimini-products/', '/object/public/jaimini-incoming/'));
  check('incoming bucket not public', incoming.status >= 400, String(incoming.status));

  // Edit + show on website
  await owner.goto(productUrl);
  await owner.fill('#price', '');
  await owner.check('text=Show on website');
  await owner.click('form button[type=submit]');
  check('save edit', await toast(owner, /Saved/));
  await owner.waitForLoadState('networkidle');
  check('header badge follows the save', /On website/.test(await owner.locator('main header').first().textContent()));

  // Import
  await owner.goto(B + '/products/import');
  await owner.setInputFiles('input[aria-label="Product file"]', FX + 'bad.csv');
  await owner.click('text=Check file');
  const bad = await owner.locator('[data-testid=import-result]').textContent({ timeout: 20000 });
  check('bad CSV: every problem row reported', /Problems: 4/.test(bad) && /Unknown category/.test(bad) && /not a price/.test(bad) && /more than once/.test(bad) && /yes or no/.test(bad), bad);
  check('bad CSV: rows named by their spreadsheet row', /Row 2: Unknown category/.test(bad) && /Row 5: .*yes or no/.test(bad), bad);
  check('bad CSV: unknown column reported, no import button', /Ignored columns: colour/.test(bad) && !(await owner.getByRole('button', { name: /^Import \d/ }).count()));
  await owner.setInputFiles('input[aria-label="Product file"]', FX + 'good.csv');
  await owner.click('text=Check file');
  check('good CSV checked: 2 new', /New: 2/.test(await owner.locator('[data-testid=import-result]').textContent({ timeout: 20000 })));
  await owner.getByRole('button', { name: 'Import 2 products' }).click();
  check('good CSV imported', await toast(owner, /2 added/));
  await owner.setInputFiles('input[aria-label="Product file"]', FX + 'good.csv');
  await owner.click('text=Check file');
  check('re-import counts as updates', /New: 0 · Updates: 2/.test(await owner.locator('[data-testid=import-result]').textContent({ timeout: 20000 })));

  // Export
  const exp = await ctx.request.get(B + '/products/export');
  const csv = await exp.text();
  check('export is CSV download', /attachment/.test(exp.headers()['content-disposition'] || '') && csv.includes('E2E-IMP-1'));
  check('export neutralises formulas', csv.includes(`"'=HYPERLINK(""http://evil.example"",""click"")"`) && !/,=HYPERLINK/.test(csv));
  check('export shows empty price as empty', /E2E-SUN-1,E2E Test Sunscreen,Skin Care Products,Sunscreens & Moisturizers,,50 ml,,1200\.00,yes/.test(csv), csv.split('\n').find((l) => l.includes('E2E-SUN-1')));

  // Counts that use subqueries (regression: a bare "id" bound to the subquery's own table)
  await owner.goto(B + '/');
  check('overview counts: 2 new products without a photo', (await tile('No photo')) === baseNoPhoto + 2, `${await tile('No photo')} vs base ${baseNoPhoto}`);
  await owner.goto(B + '/staff');
  check('staff page: signed-in owner is Active', /Active/.test(await owner.locator('tr', { hasText: OWNER_EMAIL }).textContent()));

  // List: search, filter, pagination links, bulk
  await owner.goto(B + '/products?q=E2E');
  check('search finds 3', (await owner.textContent('main')).includes('3 products'));
  await owner.goto(B + '/products?q=E2E&status=no-price');
  check('no-price filter', (await owner.locator('tbody tr').count()) === 2);
  await owner.goto(B + '/products?q=E2E');
  await owner.check('input[aria-label="Select all"]');
  await owner.getByRole('button', { name: 'Show on website' }).click();
  check('bulk publish', await toast(owner, /now on the website/));
  await owner.waitForLoadState('networkidle');
  await owner.goto(B + '/products?q=%25');
  check('search treats % literally', (await owner.textContent('main')).includes('0 products'));

  // Categories: list → detail
  await owner.goto(B + '/categories');
  check('categories table lists 8', (await owner.locator('tbody tr').count()) === 8);
  const skinRow = owner.locator('tr', { hasText: 'Skin Care Products' });
  check('category product count', (await skinRow.locator('td').nth(3).textContent()).trim() === '2', await skinRow.textContent());
  await skinRow.getByRole('link', { name: 'Skin Care Products' }).click();
  await owner.waitForURL(/\/categories\/[0-9a-f-]{36}$/);
  check('category detail page', (await owner.textContent('h1')) === 'Skin Care Products' && /2 products/.test(await owner.textContent('main')));
  await owner.fill('#nameNe', 'छाला हेरचाह');
  await owner.getByRole('button', { name: 'Save changes' }).click();
  check('category saved', await toast(owner, /Saved/));
  await owner.fill('input[aria-label="New subcategory in Skin Care Products"]', 'E2E Sub');
  await owner.getByRole('button', { name: 'Add', exact: true }).click();
  check('add subcategory', await toast(owner, /Added/));
  await owner.getByRole('button', { name: 'Rename E2E Sub' }).click();
  await owner.fill('input[aria-label="Subcategory name"]', 'E2E Sub Two');
  await owner.getByRole('button', { name: 'Save name' }).click();
  check('rename subcategory', await toast(owner, /Renamed/));
  await owner.getByRole('button', { name: 'Remove E2E Sub Two' }).click();
  await confirm(owner, 'Remove');
  check('remove subcategory (after confirming)', await toast(owner, /Removed/));
  await owner.fill('#nameNe', '');
  await owner.getByRole('button', { name: 'Save changes' }).click();
  await toast(owner, /Saved/);
  await owner.fill('#name', 'Medical Items');
  await owner.getByRole('button', { name: 'Save changes' }).click();
  check('rename to an existing category name refused', /already exists/.test(await formError(owner)));
  await owner.reload();
  check('category with products has no Delete', (await owner.getByRole('button', { name: 'Delete', exact: true }).count()) === 0);

  // Add a category, then delete it while it's empty
  await owner.goto(B + '/categories');
  await owner.getByRole('button', { name: 'Add category' }).click();
  await owner.fill('#category-name', 'Skin Care Products');
  await owner.locator('[role="dialog"]').getByRole('button', { name: 'Add category' }).click();
  check('add category: duplicate name refused', /already exists/.test(await owner.locator('[role="dialog"] [role="alert"]').textContent({ timeout: 10000 })));
  await owner.fill('#category-name', 'E2E Baby Care');
  await owner.locator('[role="dialog"]').getByRole('button', { name: 'Add category' }).click();
  await owner.waitForURL(/\/categories\/[0-9a-f-]{36}$/);
  check('add category: opens it, hidden, at /e2e-baby-care', (await owner.textContent('h1')) === 'E2E Baby Care' && /Hidden/.test(await owner.textContent('main header')) && /\/e2e-baby-care/.test(await owner.textContent('main')));
  await owner.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirm(owner, 'Delete category');
  await owner.waitForURL(/\/categories$/);
  check('delete empty category', (await owner.locator('tbody tr', { hasText: 'E2E Baby Care' }).count()) === 0);
  await owner.goto(B + '/categories?q=skin');
  check('category search', (await owner.locator('tbody tr').count()) === 1 && /Skin Care Products/.test(await owner.locator('tbody').textContent()));

  // A bigger list: 30 products for pages, filters and sorting. Odd ones are in a subcategory, every 5th is featured.
  const rows = Array.from({ length: 30 }, (_, k) => {
    const i = k + 1;
    const n = String(i).padStart(2, '0');
    return [`E2E-PG-${n}`, `E2E Page Item ${n}`, i === 30 ? 'nutritional-supplements' : 'skin-care', i % 2 ? 'Sunscreens & Moisturizers' : '', String(i * 10), 'yes', i % 5 ? 'no' : 'yes'].join(',');
  });
  const csv30 = path.join(os.tmpdir(), 'jaimini-e2e-30.csv');
  fs.writeFileSync(csv30, ['sku,name,category,subcategory,price,published,featured', ...rows].join('\n'));
  await owner.goto(B + '/products/import');
  await owner.setInputFiles('input[aria-label="Product file"]', csv30);
  await owner.click('text=Check file');
  await owner.getByRole('button', { name: 'Import 30 products' }).click();
  check('30 products imported', await toast(owner, /30 added/));

  const names = () => owner.locator('tbody tr td:nth-child(3) a').allTextContents();
  await owner.goto(B + '/products?q=E2E-PG&size=25&sort=name');
  check('25 per page, with a "Showing" line', (await owner.locator('tbody tr').count()) === 25 && /Showing 1–25 of 30/.test(await owner.textContent('main')));
  await owner.getByRole('link', { name: 'Page 2' }).click();
  await owner.waitForURL(/page=2/);
  check('numbered page 2 has the rest, filters kept', (await owner.locator('tbody tr').count()) === 5 && /Showing 26–30 of 30/.test(await owner.textContent('main')) && /q=E2E-PG/.test(owner.url()));

  await owner.goto(B + '/products?q=E2E-PG');
  await owner.fill('input[aria-label="Lowest price"]', '100');
  await owner.fill('input[aria-label="Highest price"]', '150');
  await owner.selectOption('select[aria-label="Sort by"]', 'price-desc');
  await owner.getByRole('button', { name: 'Apply' }).click();
  await owner.waitForURL(/min=100/);
  const priced = await names();
  check('price range and price sort', JSON.stringify(priced) === JSON.stringify(['15', '14', '13', '12', '11', '10'].map((n) => `E2E Page Item ${n}`)), JSON.stringify(priced));

  await owner.goto(B + '/products?q=E2E-PG');
  const subSelect = owner.locator('select[aria-label="Subcategory"]');
  check('subcategory waits for a category', await subSelect.isDisabled());
  await owner.selectOption('select[aria-label="Category"]', { label: 'Skin Care Products' });
  await subSelect.selectOption({ label: 'Sunscreens & Moisturizers' });
  await owner.getByRole('button', { name: 'Apply' }).click();
  await owner.waitForURL(/sub=/);
  check('subcategory filter', /Showing 1–15 of 15/.test(await owner.textContent('main')), (await owner.textContent('main')).slice(0, 300));

  await owner.goto(B + '/products?q=E2E-PG&flag=featured');
  check('"Marked as Featured" filter', /Showing 1–6 of 6/.test(await owner.textContent('main')) && (await owner.locator('tbody tr', { hasText: 'Featured' }).count()) === 6);
  await owner.locator('form[role=search] a', { hasText: 'Clear' }).click();
  await owner.waitForURL(/\/products$/);
  check('Clear removes every filter', (await owner.inputValue('input[aria-label="Search products"]')) === '');

  // Member discount: standard rate, a category rate, a product's own rate and "no discount".
  await owner.goto(B + '/discounts');
  const originalPct = await owner.inputValue('#standardPct');
  await owner.fill('#standardPct', '10');
  await owner.getByRole('button', { name: 'Save', exact: true }).click();
  check('standard member discount saved', await toast(owner, /Member discount saved/));
  await owner.goto(B + '/categories?q=skin');
  await owner.getByRole('link', { name: 'Skin Care Products' }).click();
  await owner.getByLabel('Its own %').check();
  await owner.fill('input[aria-label="Member discount percent"]', '15');
  await owner.getByRole('button', { name: 'Save discount' }).click();
  check('category discount saved', await toast(owner, /Member discount saved/));

  const openProduct = async (sku) => {
    await owner.goto(B + `/products?q=${sku}`);
    await owner.locator('tbody tr td:nth-child(3) a').first().click();
    await owner.waitForURL(/\/products\/[0-9a-f-]{36}$/);
  };
  await openProduct('E2E-PG-03');
  check('product form shows what Standard means', /15% off, the Skin Care Products rate/.test(await owner.textContent('main')));
  await openProduct('E2E-PG-01');
  await owner.getByLabel('Its own %').check();
  await owner.getByRole('button', { name: 'Save changes' }).click();
  check('custom % left empty is refused', /Enter the member discount %/.test(await formError(owner)));
  await owner.fill('input[aria-label="Member discount percent"]', '120');
  await owner.getByRole('button', { name: 'Save changes' }).click();
  check('a % over 100 is refused', /not a percentage from 0 to 100/.test(await formError(owner)));
  await owner.fill('input[aria-label="Member discount percent"]', '20');
  await owner.getByRole('button', { name: 'Save changes' }).click();
  check('product discount saved', await toast(owner, /Saved/));
  await openProduct('E2E-PG-02');
  await owner.getByLabel('No member discount').check();
  await owner.getByRole('button', { name: 'Save changes' }).click();
  await toast(owner, /Saved/);

  await owner.goto(B + '/products?q=E2E-PG&sort=name&size=100');
  const member = async (n) => (await owner.locator('tbody tr', { hasText: `E2E Page Item ${n}` }).locator('td').nth(5).textContent()).trim();
  check('list shows each product\'s member discount and where it comes from', (await member('01')) === '20%own rate' && (await member('02')) === 'Noneturned off' && (await member('03')) === '15%category' && (await member('30')) === '10%standard', [await member('01'), await member('02'), await member('03'), await member('30')].join(' | '));
  const feedRes = await fetch(B + '/api/catalog', { headers: { authorization: `Bearer ${process.env.CATALOG_TOKEN}` } }).then((r) => r.json());
  const fp = (sku) => feedRes.products.find((x) => x.sku === sku)?.memberDiscountPct;
  check('the website feed carries each product\'s rate', fp('E2E-PG-01') === 20 && fp('E2E-PG-02') === 0 && fp('E2E-PG-03') === 15 && fp('E2E-PG-30') === 10 && feedRes.memberDiscount?.standardPct === 10, JSON.stringify([fp('E2E-PG-01'), fp('E2E-PG-02'), fp('E2E-PG-03'), fp('E2E-PG-30'), feedRes.memberDiscount]));

  await owner.goto(B + '/activity');
  check('activity log tells the discount story', /Changed the standard member discount: \d+% → 10%/.test(await owner.textContent('main')) && /member discount: standard → 15%/.test(await owner.textContent('main')));

  // Put the real settings back: the standard rate and Skin Care's rate.
  await owner.goto(B + '/discounts');
  await owner.fill('#standardPct', originalPct);
  await owner.getByRole('button', { name: 'Save', exact: true }).click();
  await toast(owner, /Member discount saved/);
  await owner.goto(B + '/categories?q=skin');
  await owner.getByRole('link', { name: 'Skin Care Products' }).click();
  await owner.getByRole('radio', { name: /^Standard/ }).check();
  await owner.getByRole('button', { name: 'Save discount' }).click();
  check('settings put back', await toast(owner, /Member discount saved/));

  // Staff permissions
  await owner.goto(B + '/staff');
  await owner.getByRole('button', { name: 'Add staff' }).click();
  await owner.fill('#staff-name', 'E2E Staff');
  await owner.fill('#staff-email', 'staff.e2e@moonlapse.test');
  await owner.click('text=Add and get link');
  const staffLink = await owner.locator('input[aria-label="Access link"]').inputValue({ timeout: 15000 });
  await owner.keyboard.press('Escape');
  const sctx = await browser.newContext();
  const staff = await sctx.newPage();
  watch(staff, 'staff', errors);
  await join(staff, staffLink, 'staff.e2e@moonlapse.test', password());
  const nav = await staff.locator('nav').first().textContent();
  check('staff nav: Products yes, Categories and Member discount no', nav.includes('Products') && !nav.includes('Categories') && !nav.includes('Member discount'), nav);
  for (const p of ['/categories', '/discounts', '/products/import', '/products/export']) {
    const r = await sctx.request.get(B + p, { maxRedirects: 0 });
    check(`staff gets 404 on ${p}`, r.status() === 404, String(r.status()));
  }
  await staff.goto(productUrl);
  await staff.getByRole('button', { name: 'More actions' }).click();
  await staff.getByRole('menuitem', { name: 'Archive' }).click();
  await confirm(staff, 'Archive');
  check('staff can archive (after confirming)', await toast(staff, /Archived/));
  await staff.waitForLoadState('networkidle');
  check('archived product opens read-only', await staff.locator('#name:disabled').waitFor({ timeout: 10000 }).then(() => true, () => false));
  await staff.getByRole('button', { name: 'More actions' }).click();
  const restore = await staff.getByRole('menuitem', { name: 'Restore' }).waitFor({ timeout: 10000 }).then(() => true, () => false);
  check('staff can restore but not delete', restore && !(await staff.getByRole('menuitem', { name: 'Delete for good' }).count()));
  await staff.keyboard.press('Escape');

  // Owner deletes the archived product (its photos go too)
  await owner.goto(productUrl);
  await owner.getByRole('button', { name: 'More actions' }).click();
  await owner.getByRole('menuitem', { name: 'Delete for good' }).click();
  await confirm(owner, 'Delete for good');
  await owner.waitForURL('**/products?status=archived', { timeout: 20000 });
  const k = process.env.SUPABASE_SECRET_KEY; // ask storage itself, not the CDN (which may keep a cached copy)
  const goneImg = await fetch(imgSrc.replace('/object/public/', '/object/authenticated/'), { headers: { apikey: k, Authorization: `Bearer ${k}` } });
  check('delete removes product and its photo files', goneImg.status >= 400, String(goneImg.status));

  // Activity log, with the area filter
  await owner.goto(B + '/activity?area=products');
  const log = await owner.textContent('main');
  check('activity log names product changes', /Added product "E2E Test Sunscreen"/.test(log) && /Deleted product "E2E Test Sunscreen"/.test(log) && /Added a product photo/.test(log));
  check('products filter leaves out staff changes', !/Added E2E Staff/.test(log));

  check('no browser errors', errors.length === 0, errors.join(' | '));
  await browser.close();
});
