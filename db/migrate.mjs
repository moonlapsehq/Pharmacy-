// Applies db/migrations/*.sql in order (each in its own transaction), then db/grants.sql,
// then sets the app role's password from .env. Run: npm run migrate (inside db/).
import { readdirSync, readFileSync } from 'node:fs';
import postgres from 'postgres';

const { DATABASE_ADMIN_URL, DATABASE_APP_PASSWORD } = process.env;
if (!DATABASE_ADMIN_URL) throw new Error('DATABASE_ADMIN_URL missing in .env');

const dir = new URL('./migrations/', import.meta.url);
const sql = postgres(DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });

try {
  const [{ exists }] = await sql`select to_regclass('jaimini.schema_migrations') is not null as exists`;
  const done = new Set(exists ? (await sql`select name from jaimini.schema_migrations`).map((r) => r.name) : []);

  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue;
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(new URL(file, dir), 'utf8'));
      await tx`insert into jaimini.schema_migrations (name) values (${file})`;
    });
    console.log('applied', file);
  }

  await sql.unsafe(readFileSync(new URL('./grants.sql', import.meta.url), 'utf8'));

  if (DATABASE_APP_PASSWORD) {
    if (!/^[0-9a-f]{32,}$/.test(DATABASE_APP_PASSWORD)) throw new Error('DATABASE_APP_PASSWORD must be long hex');
    await sql.unsafe(`alter role jaimini_app password '${DATABASE_APP_PASSWORD}'`);
  }
  console.log('grants applied, app role ready');
} finally {
  await sql.end();
}
