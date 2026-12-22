// End-to-end test for Customer Member Auth (30-day rolling sessions), Member vs Non-Member
// WhatsApp checkout, and the Admin Dashboard /members page (navigation, search, filters, actions).
// Requires migration 0010_members.sql applied and a local dashboard running on E2E_BASE_URL.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { BASE as B, ROOT, OWNER_EMAIL, check, password, launch, createOwner, signIn, toast, confirm, run } from './helpers.mjs';

const W = 'http://localhost:4177';
const MEMBER_EMAIL = 'member.e2e@moonlapse.test';
const MEMBER_PHONE = '9800001122';
const MEMBER_NAME = 'E2E Test Member';
const MEMBER_ADDR = 'Birauta Chowk, Pokhara-17';

const sql = postgres(process.env.DATABASE_ADMIN_URL || process.env.DATABASE_URL, { max: 1, onnotice: () => {} });

async function cleanup() {
  await sql`delete from jaimini.members where email like '%@moonlapse.test'`;
  await sql`delete from jaimini.users where email like '%@moonlapse.test'`;
  await sql`delete from jaimini.audit_log where actor_id is not null and after->>'name' = ${MEMBER_NAME}`;
  await sql`delete from jaimini.rate_limits where key like 'member:%'`;
}

function serveDist() {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const py = spawn('python3', ['-m', 'http.server', '4177', '--bind', '127.0.0.1', '--directory', path.join(ROOT, 'dist')], { stdio: 'ignore' });
  void mime;
  return py;
}

run(async () => {
  await cleanup();
  const buildRes = spawnSync('node', ['build.mjs'], {
    cwd: ROOT,
    env: { ...process.env, API_URL: B, CATALOG_URL: B + '/api/catalog' },
    encoding: 'utf8',
  });
  check('storefront builds with local API_URL', buildRes.status === 0, buildRes.stderr);

  const server = serveDist();
  let browser;
  try {
    // Wait for static server.
    for (let i = 0; i < 20; i++) {
      const ok = await fetch(W + '/').then((r) => r.ok, () => false);
      if (ok) break;
      await new Promise((r) => setTimeout(r, 250));
    }

    browser = await launch();

    // 1. Customer signup -> auto-login -> 30-day HttpOnly cookie
    const sCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const sp = await sCtx.newPage();
    const memberPw = password();
    await sp.goto(W + '/register/');
    await sp.fill('#reg-name', MEMBER_NAME);
    await sp.fill('#reg-mobile', MEMBER_PHONE);
    await sp.fill('#reg-email', MEMBER_EMAIL);
    await sp.fill('#reg-pw', memberPw);
    await sp.fill('#reg-pw2', memberPw);
    await sp.check('#reg-terms');
    await sp.click('#register-form button[type=submit]');
    await sp.waitForURL(W + '/account/', { timeout: 15000 });
    check('signup auto-logs in to /account/', (await sp.textContent('#account-root')).includes(MEMBER_NAME));

    const cookies = await sCtx.cookies(B + '/api/member');
    const sessCookie = cookies.find((c) => c.name === 'jp_member_session');
    check('30-day HttpOnly session cookie set', !!sessCookie && sessCookie.httpOnly === true && sessCookie.expires - Date.now() / 1000 > 29 * 86400);

    // 2. Duplicate signup refused
    const dupRes = await sp.evaluate(async ({ api, email, phone, pw }) => {
      const r = await fetch(`${api}/api/member/signup`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Dup', email, phone, password: pw }),
      });
      return r.status;
    }, { api: B, email: MEMBER_EMAIL, phone: MEMBER_PHONE, pw: memberPw });
    check('duplicate signup refused (409)', dupRes === 409, `got ${dupRes}`);

    // 3. Sliding 30-day renewal (simulate last_seen_at > 24h ago)
    await sql`update jaimini.member_sessions set last_seen_at = now() - interval '2 days', expires_at = now() + interval '28 days' where member_id in (select id from jaimini.members where email = ${MEMBER_EMAIL})`;
    const [beforeSlide] = await sql`select expires_at from jaimini.member_sessions where member_id in (select id from jaimini.members where email = ${MEMBER_EMAIL})`;
    await Promise.all([
      sp.waitForResponse((r) => r.url().includes('/api/member/me') && r.request().method() === 'GET' && r.status() === 200),
      sp.reload(),
    ]);
    await sp.waitForFunction(() => document.querySelector('#account-root')?.textContent?.includes('Welcome'));
    const [afterSlide] = await sql`select expires_at from jaimini.member_sessions where member_id in (select id from jaimini.members where email = ${MEMBER_EMAIL})`;
    check('session slides forward to +30d after 24h activity', new Date(afterSlide.expires_at) > new Date(beforeSlide.expires_at));

    // 4. Update profile address (via Profile & Delivery tab)
    await sp.click('#tab-profile');
    await sp.fill('#acc-addr', MEMBER_ADDR);
    await Promise.all([
      sp.waitForResponse((r) => r.url().includes('/api/member/me') && r.request().method() === 'PATCH' && r.status() === 200),
      sp.click('#acc-profile-form button[type=submit]'),
    ]);
    const [addrRow] = await sql`select address from jaimini.members where email = ${MEMBER_EMAIL}`;
    check('profile update saves address', addrRow?.address === MEMBER_ADDR, `got ${addrRow?.address}`);

    // 5. Login by mobile number after logout
    await sp.click('#acc-logout-btn');
    await sp.waitForFunction(() => document.querySelector('#account-root')?.textContent?.includes('Guest'));
    await sp.goto(W + '/login/');
    await sp.fill('#login-id', `+977 ${MEMBER_PHONE}`);
    await sp.fill('#login-pw', memberPw);
    await sp.click('#login-form button[type=submit]');
    await sp.waitForURL(W + '/account/', { timeout: 15000 });
    check('login works with formatted Nepal mobile number', (await sp.textContent('#account-root')).includes(MEMBER_NAME));

    // 6. Member vs Non-Member WhatsApp checkout message on /checkout/
    const sampleCatalog = fs.readFileSync(path.join(ROOT, 'dist', 'catalog.js'), 'utf8');
    const products = JSON.parse(sampleCatalog.match(/export const PRODUCTS = (.*);/)[1]);
    const firstProd = products.find((p) => p.price != null);
    check('catalog build includes priced products', !!firstProd, `found ${products.length} products`);
    if (firstProd) {
      await sp.evaluate((sku) => localStorage.setItem('jp_cart_v1', JSON.stringify([{ sku, qty: 1 }])), firstProd.sku);
      await sp.goto(W + '/checkout/');
      await sp.waitForSelector('#co-wa-preview', { timeout: 10000 });
      const memberMsg = await sp.textContent('#co-wa-preview');
      check('member checkout WhatsApp preview includes member details', /Customer Type: Member/.test(memberMsg) && memberMsg.includes(MEMBER_NAME) && memberMsg.includes(MEMBER_EMAIL) && memberMsg.includes(MEMBER_PHONE));

      // 6b. Member places order -> appears Pending on /account/ and Admin /members/[id] -> Admin approves -> /account/ shows Approved
      const orderRes = await sp.evaluate(async ({ api, sku }) => {
        const r = await fetch(`${api}/api/member/orders`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: [{ sku, qty: 1 }], fulfillment: 'whatsapp' }),
        });
        return { status: r.status, body: await r.json() };
      }, { api: B, sku: firstProd.sku });
      check('member order created server-side (201)', orderRes.status === 201 && orderRes.body?.order?.status === 'pending', JSON.stringify(orderRes));
      const createdRef = orderRes.body?.order?.orderRef;
      await sp.goto(W + '/account/');
      await sp.waitForFunction((ref) => document.querySelector('#acc-orders-list')?.textContent?.includes(ref), createdRef, { timeout: 15000 });
      check('member account shows pending order', (await sp.textContent('#acc-orders-list')).includes('Pending Confirmation'));

      // Check Admin /members -> click member profile -> Approve order
      const dCtx2 = await browser.newContext({ viewport: { width: 1360, height: 900 } });
      const dp2 = await dCtx2.newPage();
      const tmpOwnerPw = password();
      await dp2.goto(createOwner());
      await dp2.fill('#password', tmpOwnerPw);
      await dp2.fill('#confirm', tmpOwnerPw);
      await dp2.click('button[type=submit]');
      await dp2.waitForURL('**/login?note=invited');
      await signIn(dp2, OWNER_EMAIL, tmpOwnerPw);
      await dp2.goto(B + '/members?orders=pending');
      await dp2.getByRole('link', { name: MEMBER_NAME, exact: true }).click();
      await dp2.waitForURL(/\/members\/[0-9a-f-]+$/);
      await dp2.getByText(`#${createdRef}`).waitFor({ timeout: 15000 });
      await dp2.getByRole('button', { name: 'Approve order' }).click();
      check('admin approves order from member profile', await toast(dp2, /approved/i));

      await sp.reload();
      await sp.waitForFunction((ref) => document.querySelector('#acc-orders-list')?.textContent?.includes(ref), createdRef, { timeout: 15000 });
      check('member account updates to Approved', (await sp.textContent('#acc-orders-list')).includes('Approved'));
      await dCtx2.close();
      await sql`delete from jaimini.users where email = ${OWNER_EMAIL}`;

      // Simulate 30+ day expiry -> must require login again and checkout becomes Non-Member
      await sql`update jaimini.member_sessions set expires_at = now() - interval '1 minute' where member_id in (select id from jaimini.members where email = ${MEMBER_EMAIL})`;
      await sp.goto(W + '/checkout/');
      await sp.waitForSelector('#co-wa-preview', { timeout: 10000 });
      await sp.waitForFunction(() => document.querySelector('#co-wa-preview')?.textContent?.includes('Non-Member'));
      const guestMsg = await sp.textContent('#co-wa-preview');
      check('expired session falls back to Guest checkout (products & price only)', /Customer Type: Non-Member \(Guest\)/.test(guestMsg) && !guestMsg.includes(MEMBER_EMAIL) && !guestMsg.includes(MEMBER_PHONE));
      check('guest checkout has no forced personal-details form', (await sp.locator('#checkout-form').count()) === 0);
    }

    // 7. Admin Dashboard /members page
    const dCtx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    const dp = await dCtx.newPage();
    const ownerPw = password();
    await dp.goto(createOwner());
    await dp.fill('#password', ownerPw);
    await dp.fill('#confirm', ownerPw);
    await dp.click('button[type=submit]');
    await dp.waitForURL('**/login?note=invited');
    await signIn(dp, OWNER_EMAIL, ownerPw);

    await dp.getByRole('link', { name: 'Members' }).click();
    await dp.waitForURL(B + '/members');
    await dp.getByText(MEMBER_NAME).first().waitFor({ timeout: 15000 });
    check('members page loads via sidebar navigation', (await dp.textContent('main')).includes(MEMBER_NAME));

    // Search by phone
    await dp.fill('input[name="q"]', MEMBER_PHONE);
    await dp.click('form[role="search"] button[type="submit"]');
    await dp.waitForURL(/\/members\?q=/);
    check('search by mobile number finds member', (await dp.textContent('main')).includes(MEMBER_EMAIL));

    // Create reset link and redeem it on the storefront
    await dp.getByRole('button', { name: `Actions for ${MEMBER_NAME}` }).click();
    await dp.getByRole('menuitem', { name: 'Create password reset link' }).click();
    const resetUrl = await dp.locator('input[aria-label="Password reset link"]').inputValue({ timeout: 15000 });
    check('admin creates one-time reset link', resetUrl.includes('/login/?reset='));
    await dp.getByRole('dialog').press('Escape');

    const resetToken = new URL(resetUrl).searchParams.get('reset');
    const resetPw = password();
    await sp.goto(`${W}/login/?reset=${encodeURIComponent(resetToken)}`);
    await sp.waitForSelector('#reset-token-form', { state: 'visible', timeout: 10000 });
    await sp.fill('#reset-new-pw', resetPw);
    await sp.fill('#reset-new-pw2', resetPw);
    await sp.click('#reset-token-form button[type=submit]');
    await sp.waitForURL(W + '/account/', { timeout: 15000 });
    check('member redeems reset link and auto-logs in', (await sp.textContent('#account-root')).includes(MEMBER_NAME));

    // Deactivate member and verify reactivation
    await dp.reload();
    await dp.getByRole('button', { name: `Actions for ${MEMBER_NAME}` }).click();
    await dp.getByRole('menuitem', { name: 'Deactivate' }).click();
    await confirm(dp, 'Deactivate');
    check('admin deactivates member', await toast(dp, /deactivated/));

    await sp.reload();
    await sp.waitForFunction(() => document.querySelector('#account-root')?.textContent?.includes('Guest'));
    check('deactivated member is signed out on storefront', true);

    await dp.getByRole('button', { name: `Actions for ${MEMBER_NAME}` }).click();
    await dp.getByRole('menuitem', { name: 'Reactivate' }).click();
    check('admin reactivates member', await toast(dp, /can sign in again/));
  } finally {
    await browser?.close();
    server.kill();
    await cleanup();
    await sql.end();
  }
});
