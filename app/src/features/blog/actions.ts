'use server';
import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db, t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { INVALID, UNIQUE_VIOLATION, fail, firstIssue, pgError, type ActionResult } from '@/lib/action';
import { env } from '@/lib/env';
import { nepalToUtc } from '@/lib/format';
import { list, remove } from '@/lib/storage';
import { UNTITLED, postInput, wordCount, type PostDoc, type PostInput } from './schema';
import { allowed, nextStatus, type PostOp, type PostStatus } from './workflow';

const b = t.blogPostsInJaimini;
const pr = t.productsInJaimini;
const Id = z.uuid();
const NOT_ALLOWED = "You can't do that with this post.";
const CONFLICT = 'Someone else changed this post. Reload to see their version.';
const SLUG_TAKEN = 'Another post already uses this web address.';
const YEAR_MS = 366 * 24 * 3600_000;

const refresh = () => revalidatePath('/blog', 'layout');

/** A new, empty draft owned by the person who clicked "New post". */
export async function createPost(): Promise<ActionResult<{ id: string }>> {
  const me = await requireStaff('blog.write');
  const id = randomUUID();
  await withActor(me, (tx) => tx.insert(b).values({ id, slug: `post-${id.slice(0, 8)}`, title: UNTITLED, labels: [], authorId: me.id }));
  refresh();
  return { ok: true, id };
}

/**
 * Saves the editor's content. `expectedUpdatedAt` is the version the editor started from: if someone
 * saved in between, nothing is overwritten. The web address can't change once the post was published.
 */
export async function savePost(id: string, input: PostInput, expectedUpdatedAt: string): Promise<ActionResult<{ updatedAt: string }>> {
  const me = await requireStaff('blog.write');
  if (!Id.safeParse(id).success) return INVALID;
  const parsed = postInput(env.SUPABASE_URL).safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const v = parsed.data;
  if (v.coverPath && !v.coverPath.startsWith(`blog/${id}/`)) return fail('The cover photo is not valid.');
  if (v.productId) {
    const [prod] = await db.select({ id: pr.id }).from(pr).where(and(eq(pr.id, v.productId), isNull(pr.archivedAt)));
    if (!prod) return fail('The related product no longer exists. Pick another one or remove it.');
  }

  try {
    return await withActor(me, async (tx): Promise<ActionResult<{ updatedAt: string }>> => {
      const [post] = await tx.select().from(b).where(eq(b.id, id)).for('update');
      if (!post) return fail('This post no longer exists.');
      if (!allowed('edit', me, { status: post.status as PostStatus, authorId: post.authorId })) return fail(NOT_ALLOWED);
      if (post.updatedAt.getTime() !== new Date(expectedUpdatedAt).getTime()) return fail(CONFLICT);
      const [row] = await tx
        .update(b)
        .set({
          ...v,
          slug: post.firstPublishedAt ? post.slug : v.slug,
          // Someone else changing a reviewed post: the line now names them if they're a pharmacist, else nobody.
          ...(post.reviewerName && post.approvedBy !== me.id ? { reviewerName: me.role === 'pharmacist' ? me.name : null, approvedBy: me.id } : {}),
        })
        .where(eq(b.id, id))
        .returning({ updatedAt: b.updatedAt });
      return { ok: true, updatedAt: row.updatedAt.toISOString() };
    });
  } catch (e) {
    if (pgError(e).code === UNIQUE_VIOLATION) return fail(SLUG_TAKEN);
    throw e;
  }
  // No revalidatePath here: it would make Next re-render the open editor after every autosave and
  // throw away whatever was typed meanwhile. The blog list is rendered fresh on every visit anyway.
}

/**
 * Moves a post along: send for review, publish (now or at a Nepal-time date), unpublish, trash,
 * restore, or delete for good. Every step is checked against the rules in workflow.ts.
 */
export async function postAction(id: string, op: Exclude<PostOp, 'edit'>, opts: { publishAt?: string; expectedUpdatedAt?: string } = {}): Promise<ActionResult> {
  const me = await requireStaff('blog.write');
  if (!Id.safeParse(id).success || !['submit', 'publish', 'unpublish', 'trash', 'restore', 'delete'].includes(op)) return INVALID;

  let publishAt = new Date();
  if (op === 'publish' && opts.publishAt) {
    publishAt = nepalToUtc(opts.publishAt);
    if (Number.isNaN(publishAt.getTime())) return fail('Pick a date and time.');
    if (publishAt.getTime() < Date.now() - 60_000) return fail('Pick a time in the future, or use Publish now.');
    if (publishAt.getTime() > Date.now() + YEAR_MS) return fail('Pick a time within the next year.');
  }

  const result = await withActor(me, async (tx): Promise<ActionResult> => {
    const [post] = await tx.select().from(b).where(eq(b.id, id)).for('update');
    if (!post) return fail('This post no longer exists.');
    if (!allowed(op, me, { status: post.status as PostStatus, authorId: post.authorId })) return fail(NOT_ALLOWED);
    // Publishing or sending for review applies to the version on the person's screen, never a newer one.
    if ((op === 'publish' || op === 'submit') && post.updatedAt.getTime() !== new Date(opts.expectedUpdatedAt ?? 0).getTime()) return fail(CONFLICT);

    if (op === 'delete') {
      await tx.delete(b).where(eq(b.id, id));
      return { ok: true };
    }
    if (op === 'publish') {
      if (post.title === UNTITLED) return fail('Give the post a title before publishing.');
      if (wordCount(post.body as PostDoc) === 0) return fail('Write the post before publishing.');
      await tx
        .update(b)
        .set({
          status: 'published',
          publishAt,
          firstPublishedAt: post.firstPublishedAt ?? publishAt,
          approvedBy: me.id,
          reviewerName: me.role === 'pharmacist' ? me.name : null,
        })
        .where(eq(b.id, id));
      return { ok: true };
    }
    await tx.update(b).set({ status: nextStatus(op)! }).where(eq(b.id, id));
    return { ok: true };
  });

  // Photos go only after the row is gone; a failed clean-up leaves unused files, never a broken post.
  if (result.ok && op === 'delete') await list('jaimini-products', `blog/${id}`).then((files) => remove('jaimini-products', files)).catch(() => {});
  refresh();
  return result;
}
