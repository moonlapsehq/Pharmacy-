// Staff accounts and security: invites, roles, deactivation, headers, auth hardening, rate limit.
import { BASE as B, OWNER_EMAIL, check, password, launch, watch, createOwner, signIn, confirm, run } from './helpers.mjs';

async function acceptInvite(page, link, email, pw) {
  await page.goto(link);
  await page.fill('#password', 'password1234');
  await page.fill('#confirm', 'password1234');
  await page.click('button[type=submit]');
  const breached = await page.locator('[data-slot=alert]').textContent({ timeout: 30000 }); // asks the breached-password service
  check('breached password refused', /data leaks/.test(breached), breached);
  await page.fill('#password', pw);
  await page.fill('#confirm', pw);
  await page.click('button[type=submit]');
  await page.waitForURL('**/login?note=invited');
  await signIn(page, email, pw);
}

run(async () => {
  const ownerLink = createOwner();
  check('create-owner prints a link', /\/invite\/[A-Za-z0-9_-]{43}$/.test(ownerLink));

  const browser = await launch();
  const errors = [];
  const owner = await (await browser.newContext()).newPage();
  watch(owner, 'owner', errors);

  const anon = await (await browser.newContext()).newPage();
  await anon.goto(B + '/staff');
  check('anonymous /staff goes to login', anon.url().endsWith('/login'), anon.url());

  const ownerPw = password();
  await acceptInvite(owner, ownerLink, OWNER_EMAIL, ownerPw);
  check('owner reaches overview', (await owner.textContent('h1')).includes('Namaste'));
  await owner.goto(ownerLink);
  check('used invite link no longer works', (await owner.textContent('body')).includes("doesn't work"));

  const h = (await owner.goto(B + '/')).headers();
  check('CSP with nonce', /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/.test(h['content-security-policy'] || ''));
  check('frame + sniff + robots headers', h['x-frame-options'] === 'DENY' && h['x-content-type-options'] === 'nosniff' && /noindex/.test(h['x-robots-tag'] || ''));
  check('no x-powered-by', !h['x-powered-by']);

  await owner.goto(B + '/staff');
  await owner.getByRole('button', { name: 'Add staff' }).click();
  await owner.fill('#staff-name', 'E2E Staff');
  await owner.fill('#staff-email', 'staff.e2e@moonlapse.test');
  await owner.click('text=Add and get link');
  const staffLink = await owner.locator('input[aria-label="Access link"]').inputValue({ timeout: 10000 });
  check('owner gets staff link', /\/invite\//.test(staffLink));
  await owner.keyboard.press('Escape');

  const sctx = await browser.newContext();
  const staff = await sctx.newPage();
  watch(staff, 'staff', errors);
  const staffPw = password();
  await acceptInvite(staff, staffLink, 'staff.e2e@moonlapse.test', staffPw);
  const navText = await staff.locator('nav').first().textContent();
  check('staff nav hides owner pages', !/Staff|Activity/.test(navText), navText);
  for (const p of ['/staff', '/activity']) {
    const r = await staff.goto(B + p);
    check(`staff gets 404 on ${p}`, r.status() === 404 && /Page not found/.test(await staff.textContent('main')), String(r.status()));
  }

  await owner.goto(B + '/staff');
  check('staff list shows the link was sent', /Link sent|Active/.test(await owner.locator('tr', { hasText: 'staff.e2e@moonlapse.test' }).textContent()));
  await owner.click('button[aria-label="Actions for E2E Staff"]');
  await owner.getByRole('menuitem', { name: 'Deactivate' }).click();
  await confirm(owner, 'Deactivate');
  await owner.getByText('is deactivated and signed out').waitFor({ timeout: 15000 });
  await staff.goto(B + '/');
  check('deactivated staff is signed out', staff.url().endsWith('/login'), staff.url());
  await staff.fill('#email', 'staff.e2e@moonlapse.test');
  await staff.fill('#password', staffPw);
  await staff.click('button[type=submit]');
  const msg = await staff.locator('[data-slot=alert]').textContent({ timeout: 10000 });
  check('deactivated staff cannot sign in', /deactivated|Wrong/.test(msg), msg);

  await owner.goto(B + '/activity?area=staff');
  const log = await owner.textContent('main');
  check('activity log records staff added', log.includes('Added E2E Staff as staff'));
  check('activity log records deactivation with actor', log.includes('deactivated: false → true') && log.includes('E2E Owner'));
  check('activity log hides token hashes', !/token_hash|[0-9a-f]{64}/.test(log));

  const api = sctx.request;
  const su = await api.post(B + '/api/auth/sign-up/email', { data: { email: 'x.e2e@moonlapse.test', password: password(), name: 'X' }, headers: { origin: B } });
  check('public sign-up disabled', su.status() >= 400, String(su.status()));
  const adm = await api.post(B + '/api/auth/admin/set-role', { data: { userId: 'x', role: 'owner' }, headers: { origin: B } });
  check('no admin endpoints exposed', adm.status() === 404, String(adm.status()));

  const o2 = await (await browser.newContext()).newPage();
  await o2.goto(B + '/login');
  await signIn(o2, OWNER_EMAIL, ownerPw);
  check('owner signs in again with password only', true);

  // Rate limit last: it blocks this path for a while (cleanup resets it).
  const rl = await (await browser.newContext()).newPage();
  let limited = false;
  for (let i = 0; i < 7 && !limited; i++) {
    await rl.goto(B + '/login');
    await rl.fill('#email', OWNER_EMAIL);
    await rl.fill('#password', 'wrong-' + i);
    await rl.click('button[type=submit]');
    limited = /Too many attempts/.test(await rl.locator('[data-slot=alert]').textContent({ timeout: 10000 }));
  }
  check('sign-in rate limited after repeated failures', limited);

  check('no browser errors', errors.length === 0, errors.join(' | '));
  await browser.close();
});
