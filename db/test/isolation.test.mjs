// Proves the app role is locked inside schema `jaimini`, and Supabase's public roles can't get in.
// Run: npm test (inside db/). Needs DATABASE_URL (app role) and DATABASE_ADMIN_URL in ../.env.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';

const app = postgres(process.env.DATABASE_URL, { max: 1, prepare: false, onnotice: () => {} });
const admin = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
after(() => Promise.all([app.end(), admin.end()]));

const denied = (p) => assert.rejects(p, (e) => e.code === '42501', 'expected permission denied');

test('app connects as jaimini_app with search_path jaimini', async () => {
  const [r] = await app`select current_user as u, current_setting('search_path') as p`;
  assert.equal(r.u, 'jaimini_app');
  assert.equal(r.p, 'jaimini');
});

test('app cannot read other schemas', async () => {
  await denied(app`select 1 from auth.users limit 1`);
  await denied(app`select 1 from storage.objects limit 1`);
  await denied(app`select 1 from storage.buckets limit 1`);
  await denied(app`select 1 from vault.secrets limit 1`);
});

test('app cannot change structure or escalate', async () => {
  await denied(app`create table jaimini.x (id int)`);
  await denied(app`create schema x`);
  await denied(app`create role x`);
  await denied(app`select 1 from jaimini.schema_migrations`);
});

test('app can read the audit log but never write or erase it', async () => {
  await app`select count(*) from jaimini.audit_log`;
  await denied(app`insert into jaimini.audit_log (action) values ('fake')`);
  await denied(app`update jaimini.audit_log set action = 'x'`);
  await denied(app`delete from jaimini.audit_log`);
  await denied(app`truncate jaimini.audit_log`);
});

test('app can write events through log_event only', async () => {
  await app.begin(async (tx) => {
    await tx`select set_config('jaimini.actor_id', 'test-user', true)`;
    await tx`select jaimini.log_event('test.event', null, null, '{"ok":true}')`;
    const [r] = await tx`select actor_id, action from jaimini.audit_log order by id desc limit 1`;
    assert.deepEqual({ ...r }, { actor_id: 'test-user', action: 'test.event' });
  });
  await admin`delete from jaimini.audit_log where action = 'test.event'`;
});

test('Supabase public roles have no rights on the schema', async () => {
  for (const role of ['anon', 'authenticated', 'service_role']) {
    const [r] = await admin`select has_schema_privilege(${role}, 'jaimini', 'usage') as usage,
      has_table_privilege(${role}, 'jaimini.audit_log', 'select') as sel,
      has_function_privilege(${role}, 'jaimini.log_event(text,text,text,jsonb)', 'execute') as exec`;
    assert.deepEqual({ ...r }, { usage: false, sel: false, exec: false }, role);
  }
});

test('every table has row level security on', async () => {
  const rows = await admin`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'jaimini' and c.relkind = 'r' and not c.relrowsecurity`;
  assert.deepEqual(rows.map((r) => r.relname), []);
});

test('audit trigger records who changed what', async () => {
  await admin.begin(async (tx) => {
    await tx`create table jaimini.audit_probe (id text primary key, v int)`;
    await tx`select jaimini.audit('jaimini.audit_probe')`;
    await tx`select set_config('jaimini.actor_id', 'owner-1', true)`;
    await tx`insert into jaimini.audit_probe values ('p1', 1)`;
    await tx`update jaimini.audit_probe set v = 2`;
    const rows = await tx`select action, row_id, actor_id, before->>'v' as b, after->>'v' as a
      from jaimini.audit_log where table_name = 'audit_probe' order by id`;
    assert.deepEqual(rows.map((r) => ({ ...r })), [
      { action: 'INSERT', row_id: 'p1', actor_id: 'owner-1', b: null, a: '1' },
      { action: 'UPDATE', row_id: 'p1', actor_id: 'owner-1', b: '1', a: '2' },
    ]);
    await tx`select 1/0`; // roll the whole probe back
  }).catch((e) => { if (e.code !== '22012') throw e; });
});

test('storage buckets exist with their limits', async () => {
  const rows = await admin`select id, public, file_size_limit::bigint as size, allowed_mime_types as types
    from storage.buckets where id like 'jaimini-%' order by id`;
  assert.deepEqual(rows.map((r) => ({ ...r, size: Number(r.size) })), [
    { id: 'jaimini-incoming', public: false, size: 52428800, types: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] },
    { id: 'jaimini-products', public: true, size: 5242880, types: ['image/webp'] },
    { id: 'jaimini-rx', public: false, size: 52428800, types: ['image/webp', 'application/pdf'] },
  ]);
  const [p] = await admin`select count(*)::int as n from pg_policies where schemaname = 'storage' and (qual like '%jaimini-%' or with_check like '%jaimini-%')`;
  assert.equal(p.n, 0, 'no storage policies should open jaimini buckets to browsers');
});

test('app can write blog posts, and only known statuses are accepted', async () => {
  await app.begin(async (tx) => {
    const [p] = await tx`insert into jaimini.blog_posts (slug, title) values ('db-test-post', 'DB test') returning status, labels, body`;
    assert.equal(p.status, 'draft');
    assert.deepEqual(p.labels, []);
    await assert.rejects(tx`insert into jaimini.blog_posts (slug, title, status) values ('db-test-2', 'x', 'live')`, (e) => e.code === '23514');
    throw Object.assign(new Error('rollback'), { rollback: true });
  }).catch((e) => { if (!e.rollback) throw e; });
});

test('member discount: one settings row the app can change, and percentages stay between 0 and 100', async () => {
  await app.begin(async (tx) => {
    const [s] = await tx`select member_discount_pct::float as pct, member_discount_on_rx as rx from jaimini.settings`;
    assert.equal(s.pct, 5);
    assert.equal(s.rx, false);
    await tx`update jaimini.settings set member_discount_pct = 10`;
    await assert.rejects(tx.savepoint((sp) => sp`insert into jaimini.settings (id) values (false)`), (e) => e.code === '23514');
    await assert.rejects(tx.savepoint((sp) => sp`update jaimini.settings set member_discount_pct = 101`), (e) => e.code === '23514');
    await assert.rejects(tx.savepoint((sp) => sp`update jaimini.categories set member_discount_pct = -1`), (e) => e.code === '23514');
    await assert.rejects(tx.savepoint((sp) => sp`update jaimini.products set member_discount_pct = 150`), (e) => e.code === '23514');
    const [f] = await tx`select member_discount_pct::float as pct from jaimini.categories where slug = 'infant-formula'`;
    assert.equal(f.pct, 0, 'infant formula keeps its no-discount rule');
    throw Object.assign(new Error('rollback'), { rollback: true });
  }).catch((e) => { if (!e.rollback) throw e; });
});

test('product search has a trigram index, so it stays fast at 1 lakh products', async () => {
  const rows = await admin`select indexname from pg_indexes where schemaname = 'jaimini' and tablename = 'products' and indexdef ilike '%gin_trgm_ops%'`;
  assert.ok(rows.length >= 1, 'expected a trigram index on products');
});
