// End-to-end test for member prescriptions and blog posts linked to a product:
// - the website's /prescription/ page asks signed-out visitors to register, and a member sends
//   photo + PDF in one tap (saved in the dashboard, WhatsApp opened with the RX reference);
// - the member's dashboard page shows the files and a pharmacist marks them Verified with a note,
//   which the member then sees in their account;
// - a blog post gets a related product in the editor (browse and search) and the feed sends it.
// Requires migration 0012 and a local dashboard on E2E_BASE_URL. Never press Publish here.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import postgres from 'postgres';
import { BASE as B, ROOT, FIXTURES, OWNER_EMAIL, check, password, launch, createOwner, join, toast, run, watch } from './helpers.mjs';
import { close as closeDb, seedPost } from './db.mjs';

const W = 'http://localhost:4178';
const MEMBER_EMAIL = 'rx.e2e@moonlapse.test';
const MEMBER_NAME = 'E2E Rx Member';
const POST_TITLE = 'E2E related product post';
const sql = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
/** The post's saved product once it equals `want` (autosave runs 3 s after the last change), or what it is after 30 s. */
async function savedProduct(postId, want) {
  let got;
  for (let i = 0; i < 60; i++) {
    [{ product_id: got }] = await sql`select product_id from jaimini.blog_posts where id = ${postId}`;
    if (got === want) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  return got;
}

async function removeRxFiles() {
  const rows = await sql`select f.path from jaimini.member_prescription_files f join jaimini.member_prescriptions p on p.id = f.prescription_id join jaimini.members m on m.id = p.member_id where m.email like '%@moonlapse.test'`;
  if (!rows.length) return 0;
  const k = process.env.SUPABASE_SECRET_KEY;
  const res = await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/jaimini-rx`, {
    method: 'DELETE',
    headers: { apikey: k, Authorization: `Bearer ${k}`, 'content-type': 'application/json' },
    body: JSON.stringify({ prefixes: rows.map((r) => r.path) }),
  });
  return res.ok ? rows.length : -1;
}

async function cleanup() {
  await removeRxFiles();
  await sql`delete from jaimini.members where email like '%@moonlapse.test'`; // prescriptions and their file rows go with it
  await sql`delete from jaimini.audit_log where action = 'member.rx.status' and after->>'name' = ${MEMBER_NAME}`;
  await sql`delete from jaimini.blog_posts where title like 'E2E%'`;
}

run(async () => {
  await cleanup();
  const built = spawnSync('node', ['build.mjs'], { cwd: ROOT, env: { ...process.env, API_URL: B, CATALOG_URL: B + '/api/catalog' }, encoding: 'utf8' });
  check('website builds against the local dashboard', built.status === 0, built.stderr);
  const server = spawn('python3', ['-m', 'http.server', '4178', '--bind', '127.0.0.1', '--directory', path.join(ROOT, 'dist')], { stdio: 'ignore' });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-e2e-'));
  const pdf = path.join(tmp, 'doctor note.pdf');
  fs.writeFileSync(pdf, '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
  let browser;
  try {
    for (let i = 0; i < 20 && !(await fetch(W + '/').then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 250));
    browser = await launch();
    const errors = [];

    // 1. Signed out: the page asks to register; Register returns to the form.
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await mCtx.addInitScript(() => {
      window.__opened = [];
      window.open = (u) => (window.__opened.push(u), {});
    });
    const mp = await mCtx.newPage();
    watch(mp, 'member', errors);
    await mp.goto(W + '/prescription/');
    await mp.waitForSelector('[data-rx-gate]:not([hidden])');
    check('signed out: register / sign in shown, form hidden', !(await mp.locator('[data-rx-widget] form').isVisible()));
    await mp.click('[data-rx-gate] a[href^="/register/"]');
    const pw = password();
    await mp.fill('#reg-name', MEMBER_NAME);
    await mp.fill('#reg-mobile', '9800003344');
    await mp.fill('#reg-email', MEMBER_EMAIL);
    await mp.fill('#reg-pw', pw);
    await mp.fill('#reg-pw2', pw);
    await mp.check('#reg-terms');
    await mp.click('#register-form button[type=submit]');
    await mp.waitForURL(W + '/prescription/', { timeout: 15000 });
    await mp.waitForSelector('[data-rx-widget] form:not([hidden])');
    check('after register: back on the form, name prefilled', (await mp.inputValue('#rx-name')) === MEMBER_NAME);

    // 2. One tap: photo + PDF saved, WhatsApp opened with the reference.
    await mp.setInputFiles('#rx-file-main', [FIXTURES + 'good.jpg', pdf]);
    await mp.fill('#rx-notes', 'E2E: for 5 days');
    await mp.check('[name="rxConsent"]');
    const [resp] = await Promise.all([
      mp.waitForResponse((r) => r.url() === B + '/api/member/prescriptions' && r.request().method() === 'POST', { timeout: 60000 }),
      mp.click('[data-rx-widget] [type=submit]'),
    ]);
    check('upload accepted (201)', resp.status() === 201, `got ${resp.status()} ${await resp.text()}`);
    await mp.waitForSelector('[data-rx-out]:not([hidden])');
    const [rx] = await sql`select p.*, (select count(*)::int from jaimini.member_prescription_files f where f.prescription_id = p.id) files, (select array_agg(kind order by position) from jaimini.member_prescription_files f where f.prescription_id = p.id) kinds from jaimini.member_prescriptions p join jaimini.members m on m.id = p.member_id where m.email = ${MEMBER_EMAIL}`;
    check('saved with 2 files (photo, pdf)', rx?.files === 2 && rx.kinds.join() === 'image,pdf', JSON.stringify(rx?.kinds));
    const opened = await mp.evaluate(() => window.__opened);
    check('WhatsApp opened once with the RX reference', opened.length === 1 && opened[0].startsWith('https://wa.me/') && decodeURIComponent(opened[0]).includes(rx?.rx_ref), JSON.stringify(opened));
    const outText = await mp.textContent('[data-rx-out]');
    check('page says sent, with the reference', outText.includes(rx?.rx_ref));

    // A file that only pretends to be a photo is refused and nothing is saved.
    const bad = await mp.evaluate(async (api) => {
      const fd = new FormData();
      fd.append('name', 'X');
      fd.append('phone', '9800000000');
      fd.append('files', new Blob(['not an image at all, just text'], { type: 'image/jpeg' }), 'fake.jpg');
      const r = await fetch(`${api}/api/member/prescriptions`, { method: 'POST', credentials: 'include', body: fd });
      return r.status;
    }, B);
    const [{ n }] = await sql`select count(*)::int n from jaimini.member_prescriptions p join jaimini.members m on m.id = p.member_id where m.email = ${MEMBER_EMAIL}`;
    check('fake photo refused, nothing extra saved', bad === 400 && n === 1, `status ${bad}, rows ${n}`);

    // 3. Dashboard: the member's Prescriptions tab shows the files; a pharmacist (owner) verifies it.
    const link = createOwner();
    const oCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const op = await oCtx.newPage();
    watch(op, 'owner', errors);
    await join(op, link, OWNER_EMAIL, password());
    await op.goto(`${B}/members/${rx.member_id}`);
    await op.getByRole('tab', { name: /Prescriptions/ }).click();
    await op.waitForSelector(`text=${rx.rx_ref}`);
    const img = op.locator('img[alt^="Prescription photo"]').first();
    await img.scrollIntoViewIfNeeded();
    const loaded = await img.evaluate((el) => (el.complete ? el.naturalWidth : new Promise((r) => el.addEventListener('load', () => r(el.naturalWidth), { once: true }))));
    check('dashboard: the photo loads from private storage', loaded > 0, `naturalWidth ${loaded}`);
    const pdfHref = await op.getByRole('link', { name: /Open PDF/ }).getAttribute('href');
    const pdfRes = await fetch(pdfHref);
    check('dashboard: the PDF link opens the file', pdfRes.ok && (await pdfRes.text()).startsWith('%PDF-'));
    const unsigned = await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/public/jaimini-rx/members/${rx.member_id}/${rx.rx_ref}/0.webp`);
    check('the files are not public', !unsigned.ok);
    await op.screenshot({ path: path.join(tmp, 'dashboard-rx.png'), fullPage: true });
    await op.getByPlaceholder('e.g. Please send a clearer photo of page 2').fill('Ready for pickup');
    await op.getByRole('button', { name: 'Verified' }).click();
    check('dashboard: marked Verified', await toast(op, /marked Verified/));
    const [after] = await sql`select status, staff_note, reviewed_by from jaimini.member_prescriptions where id = ${rx.id}`;
    check('status and note saved', after.status === 'verified' && after.staff_note === 'Ready for pickup' && !!after.reviewed_by);

    // 4. The member sees it in their account.
    await mp.goto(W + '/account/?tab=rx');
    await mp.waitForFunction((ref) => document.querySelector('#acc-rx-list')?.textContent?.includes(ref), rx.rx_ref, { timeout: 15000 });
    const acct = await mp.textContent('#acc-rx-list');
    check('account: Verified with the pharmacist note', acct.includes('Verified') && acct.includes('Ready for pickup'));

    // 5. Blog: related product by browsing, then by search; the feed sends it once published.
    const [prod] = await sql`select p.id, p.name, p.sku, c.name cat, s.name sub from jaimini.products p join jaimini.categories c on c.id = p.category_id left join jaimini.subcategories s on s.id = p.subcategory_id where p.archived_at is null and p.published and p.subcategory_id is not null order by p.name limit 1`;
    const [other] = await sql`select id, name, sku from jaimini.products where archived_at is null and published and id <> ${prod.id} order by name limit 1`;
    const postId = crypto.randomUUID();
    await seedPost({ id: postId, slug: `e2e-related-${postId.slice(0, 8)}`, title: POST_TITLE, status: 'draft' });
    await op.goto(`${B}/blog/${postId}`);
    await op.getByLabel('Category').selectOption({ label: prod.cat });
    await op.getByLabel('Subcategory').selectOption({ label: prod.sub });
    await op.getByLabel('Product', { exact: true }).selectOption({ value: prod.id });
    const p1 = await savedProduct(postId, prod.id);
    check('blog: product picked by category › subcategory › product is saved', p1 === prod.id, p1);
    await op.fill('#rp-search', other.sku);
    await op.getByRole('button', { name: new RegExp(other.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).click();
    const p2 = await savedProduct(postId, other.id);
    check('blog: product picked by search is saved', p2 === other.id, p2);
    await sql`update jaimini.blog_posts set status = 'published', publish_at = now() - interval '1 minute' where id = ${postId}`;
    const feed = await fetch(B + '/api/catalog', { headers: { authorization: `Bearer ${process.env.CATALOG_TOKEN}` } }).then((r) => r.json());
    check('feed: the post carries the product SKU', feed.posts?.find((x) => x.slug.startsWith('e2e-related-'))?.productSku === other.sku);
    await op.goto(`${B}/blog/${postId}`);
    await op.getByRole('button', { name: 'Remove the related product' }).click();
    await op.getByRole('button', { name: /^Update/ }).click();
    const p3 = await savedProduct(postId, null);
    check('blog: related product removed', p3 === null, p3);

    check('no page errors', errors.length === 0, errors.join(' | '));
    console.log('screenshot:', path.join(tmp, 'dashboard-rx.png'));
  } finally {
    await browser?.close();
    server.kill();
    const removed = await removeRxFiles();
    check('test files removed from storage', removed >= 0);
    await cleanup();
    await sql.end();
    await closeDb();
  }
});
