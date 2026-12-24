// Runs the end-to-end tests one after another, cleaning the test data after each.
//   npm run test:e2e              all of them
//   npm run test:e2e -- catalog   only e2e/catalog.e2e.mjs
// Needs: the dashboard running (E2E_BASE_URL, default http://localhost:3000), Google Chrome
// (CHROME_PATH), and the repo's .env (admin database URL, Supabase key, CATALOG_TOKEN).
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clean, close, mark } from './db.mjs';

if (process.env.E2E_CONFIRM !== 'yes') {
  console.error('These tests write to and clean the database in DATABASE_ADMIN_URL. Run them only on a development copy:\n  E2E_CONFIRM=yes npm run test:e2e');
  process.exit(2);
}

const dir = path.dirname(fileURLToPath(import.meta.url));
const ALL = ['staff', 'catalog', 'blog', 'website', 'banner', 'prescriptions'];
const chosen = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
let failed = 0;
for (const name of chosen) {
  console.log(`\n=== ${name}`);
  await mark();
  const r = spawnSync(process.execPath, [path.join(dir, `${name}.e2e.mjs`)], { stdio: 'inherit', env: process.env, cwd: path.resolve(dir, '..') });
  if (r.status !== 0) failed++;
  await clean();
}
await close();
console.log(failed ? `\n${failed} of ${chosen.length} suites failed` : `\nAll ${chosen.length} suites passed`);
process.exit(failed ? 1 : 0);
