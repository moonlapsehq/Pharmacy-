import 'server-only';
import { aliasedTable, and, asc, count, desc, eq, ilike, isNull, ne, sql, type SQL } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { z } from 'zod';
import { db, t } from '@/db';
import type { PostDoc, PostListQuery, PostView } from './schema';
import type { PostStatus } from './workflow';

const b = t.blogPostsInJaimini;
const u = t.usersInJaimini;
const approver = aliasedTable(u, 'approver');

export const POSTS_PAGE_SIZE = 50;
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

function viewWhere(view: PostView): SQL {
  switch (view) {
    case 'all':
      return ne(b.status, 'trash');
    case 'scheduled':
      return sql`${b.status} = 'published' and ${b.publishAt} > now()`;
    case 'live':
      return sql`${b.status} = 'published' and ${b.publishAt} <= now()`;
    default:
      return eq(b.status, view);
  }
}

export async function listPosts(f: PostListQuery) {
  const where = and(viewWhere(f.view), f.q ? ilike(b.title, `%${escapeLike(f.q)}%`) : undefined);
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({ id: b.id, title: b.title, slug: b.slug, status: b.status, publishAt: b.publishAt, labels: b.labels, updatedAt: b.updatedAt, author: u.name })
      .from(b)
      .leftJoin(u, eq(u.id, b.authorId))
      .where(where)
      .orderBy(desc(b.updatedAt))
      .limit(POSTS_PAGE_SIZE)
      .offset((f.page - 1) * POSTS_PAGE_SIZE),
    db.select({ total: count() }).from(b).where(where),
  ]);
  return { rows: rows.map((r) => ({ ...r, status: r.status as PostStatus })), total, pages: Math.max(1, Math.ceil(total / POSTS_PAGE_SIZE)) };
}

/** How many posts are in each filter, for the filter pills and the Overview. */
export async function postCounts(): Promise<Record<PostView, number>> {
  const [r] = await db
    .select({
      all: sql<number>`count(*) filter (where ${b.status} <> 'trash')::int`,
      draft: sql<number>`count(*) filter (where ${b.status} = 'draft')::int`,
      review: sql<number>`count(*) filter (where ${b.status} = 'review')::int`,
      scheduled: sql<number>`count(*) filter (where ${b.status} = 'published' and ${b.publishAt} > now())::int`,
      live: sql<number>`count(*) filter (where ${b.status} = 'published' and ${b.publishAt} <= now())::int`,
      trash: sql<number>`count(*) filter (where ${b.status} = 'trash')::int`,
    })
    .from(b);
  return r;
}

/** One post with its author's and approver's names. Cached per request. */
export const getPost = cache(async (id: string) => {
  const [row] = await db
    .select({ post: b, author: u.name, approver: approver.name })
    .from(b)
    .leftJoin(u, eq(u.id, b.authorId))
    .leftJoin(approver, eq(approver.id, b.approvedBy))
    .where(eq(b.id, id));
  if (!row) return null;
  return { ...row.post, status: row.post.status as PostStatus, body: row.post.body as PostDoc, author: row.author, approver: row.approver };
});
export type Post = NonNullable<Awaited<ReturnType<typeof getPost>>>;

/** The post for an editor page, or the 404 page (also for a malformed id). */
/** Every product that can be linked from a post, for the editor's "Related product" picker. */
export async function blogProductOptions() {
  const p = t.productsInJaimini;
  return db
    .select({ id: p.id, name: p.name, sku: p.sku, categoryId: p.categoryId, subcategoryId: p.subcategoryId })
    .from(p)
    .where(isNull(p.archivedAt))
    .orderBy(asc(sql`lower(${p.name})`));
}
export type BlogProductOption = Awaited<ReturnType<typeof blogProductOptions>>[number];

export async function postOr404(rawId: string) {
  const id = z.uuid().safeParse(rawId);
  const post = id.success ? await getPost(id.data) : null;
  if (!post) notFound();
  return post;
}
