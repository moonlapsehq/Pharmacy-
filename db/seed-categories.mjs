// One-time: copies the storefront's 8 categories (and their subcategories) from ../data.js.
// Safe to re-run: existing slugs/names are left alone. Products are NOT seeded (real list comes from the owner).
import postgres from 'postgres';
import { CATEGORIES } from '../data.js';

const sql = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
try {
  await sql.begin(async (tx) => {
    await tx`select set_config('jaimini.actor_role', 'cli', true)`;
    for (const [i, c] of CATEGORIES.entries()) {
      const [row] = await tx`
        insert into jaimini.categories (slug, name, description, sort)
        values (${c.slug}, ${c.name}, ${c.shortDesc ?? null}, ${i})
        on conflict (slug) do update set slug = excluded.slug
        returning id`;
      for (const [j, name] of (c.subcategories ?? []).entries())
        await tx`insert into jaimini.subcategories (category_id, name, sort) values (${row.id}, ${name}, ${j}) on conflict do nothing`;
    }
  });
  const [n] = await sql`select (select count(*)::int from jaimini.categories) c, (select count(*)::int from jaimini.subcategories) s`;
  console.log(`categories: ${n.c}, subcategories: ${n.s}`);
} finally {
  await sql.end();
}
