// Test data bookkeeping. `mark` remembers where the audit log ends; `clean` removes everything the
// test accounts made after it (products named E2E-*, @moonlapse.test users, their photos and log rows),
// so real changes made meanwhile are kept. Uses the admin connection: never point it at production data.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import postgres from 'postgres';

const MARK = path.join(os.tmpdir(), 'jaimini-e2e-audit-mark');
const sql = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });

export async function mark() {
  const [{ id }] = await sql`select coalesce(max(id), 0)::int id from jaimini.audit_log`;
  fs.writeFileSync(MARK, String(id));
  return id;
}

export async function clean() {
  const since = Number(fs.readFileSync(MARK, 'utf8'));
  const imgs = await sql`select i.path from jaimini.product_images i join jaimini.products p on p.id = i.product_id where p.sku like 'E2E-%'`;
  const files = imgs.flatMap((r) => [`${r.path}-600.webp`, `${r.path}-1200.webp`]);
  if (files.length) {
    const k = process.env.SUPABASE_SECRET_KEY;
    await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/jaimini-products`, { method: 'DELETE', headers: { apikey: k, Authorization: `Bearer ${k}`, 'content-type': 'application/json' }, body: JSON.stringify({ prefixes: files }) });
  }
  // Blog posts the test accounts started (or titled E2E…), with their photo folders.
  const posts = await sql`select id from jaimini.blog_posts where title like 'E2E%' or author_id in (select id from jaimini.users where email like '%@moonlapse.test')`;
  for (const { id } of posts) {
    const k = process.env.SUPABASE_SECRET_KEY;
    const h = { apikey: k, Authorization: `Bearer ${k}`, 'content-type': 'application/json' };
    const list = await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/list/jaimini-products`, { method: 'POST', headers: h, body: JSON.stringify({ prefix: `blog/${id}`, limit: 1000 }) }).then((r) => r.json());
    const names = Array.isArray(list) ? list.map((f) => `blog/${id}/${f.name}`) : [];
    if (names.length) await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/jaimini-products`, { method: 'DELETE', headers: h, body: JSON.stringify({ prefixes: names }) });
  }
  if (posts.length) await sql`delete from jaimini.blog_posts where id in ${sql(posts.map((x) => x.id))}`;
  await sql`delete from jaimini.audit_log where id > ${since} and (actor_id is null or actor_id in (select id::text from jaimini.users where email like '%@moonlapse.test'))`;
  await sql`delete from jaimini.products where sku like 'E2E-%'`;
  await sql`delete from jaimini.subcategories where name like 'E2E%'`;
  await sql`delete from jaimini.categories where name like 'E2E%'`;
  await sql`delete from jaimini.users where email like '%@moonlapse.test'`;
  await sql`delete from jaimini.audit_log where id > ${since} and actor_id is null`;
  await sql`delete from jaimini.rate_limits`;
}

/** Puts a blog post straight into the database, skipping the dashboard's checks (to test the website's own). Title must start with E2E. */
export async function seedPost(p) {
  await sql`insert into jaimini.blog_posts ${sql({ id: crypto.randomUUID(), labels: [], status: 'published', ...p, body: sql.json(p.body ?? { type: 'doc', content: [] }) })}`;
}

export const close = () => sql.end();
