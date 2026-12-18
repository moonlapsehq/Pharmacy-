// Shared by the end-to-end tests. They drive a real browser against a running dashboard
// (production build: `npm run build && npm start`) and the real database. See e2e/run.mjs.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const APP = path.resolve(HERE, '..');
export const ROOT = path.resolve(APP, '..');
export const FIXTURES = path.join(HERE, 'fixtures') + path.sep;
export const BASE = process.env.E2E_BASE_URL || 'http://localhost:3000';
export const OWNER_EMAIL = 'owner.e2e@moonlapse.test';

const results = [];
export const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra && !ok ? ' — ' + extra : ''}`);
export const password = () => 'Tt-' + crypto.randomBytes(12).toString('base64url');

export const launch = () => chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });

/** Collects page crashes and console errors (except expected 404s) into `errors`. */
export function watch(page, who, errors) {
  page.on('pageerror', (e) => errors.push(`${who} ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/404|Failed to load resource/.test(m.text()) && errors.push(`${who} console ${m.text()}`));
}

/** Makes the test owner with the CLI and returns their one-time access link. */
export const createOwner = () => execFileSync('npm', ['run', '-s', 'create-owner', '--', 'E2E Owner', OWNER_EMAIL], { cwd: APP, encoding: 'utf8' }).trim().split('\n').pop();

/** Opens an access link, sets the password, signs in, ends on the overview. */
export async function join(page, link, email, pw) {
  await page.goto(link);
  await page.fill('#password', pw);
  await page.fill('#confirm', pw);
  await page.click('button[type=submit]');
  await page.waitForURL('**/login?note=invited');
  await signIn(page, email, pw);
}

export async function signIn(page, email, pw) {
  await page.fill('#email', email);
  await page.fill('#password', pw);
  await page.click('button[type=submit]');
  await page.waitForURL(BASE + '/');
}

/** True once a toast matching `re` shows. */
export const toast = (page, re) => page.locator('[data-sonner-toast]', { hasText: re }).first().waitFor({ timeout: 20000 }).then(() => true, () => false);
export const formError = (page) => page.locator('form [role=alert]').textContent({ timeout: 15000 });
/** The confirm button inside the open dialog. */
export const confirm = (page, name) => page.getByRole('dialog').getByRole('button', { name, exact: true }).click();

/** Prints the results; exits non-zero if anything failed. */
export function report() {
  console.log(results.join('\n'));
  const passed = results.filter((r) => r.startsWith('PASS')).length;
  console.log(`\n${passed}/${results.length} passed`);
  if (passed !== results.length) process.exitCode = 1;
}

/** Wraps a test body: a crash still prints what passed before it. */
export const run = (fn) =>
  fn().then(report, (e) => {
    report();
    console.error('CRASH', e);
    process.exit(1);
  });
