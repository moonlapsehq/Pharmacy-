'use server';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, t } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { productImageUrl } from '@/features/products/photos';
import { startPhotoUpload, storePhoto } from '@/features/products/photo-store';
import { INVALID, fail, type ActionResult } from '@/lib/action';
import { env } from '@/lib/env';
import { allowed, type PostStatus } from './workflow';

// Photos for a post (its cover and photos in the text) live in jaimini-products/blog/<post>/.
const b = t.blogPostsInJaimini;
const Id = z.uuid();

async function editablePost(postId: string) {
  const me = await requireStaff('blog.write');
  if (!Id.safeParse(postId).success) return null;
  const [post] = await db.select({ status: b.status, authorId: b.authorId }).from(b).where(eq(b.id, postId));
  return post && allowed('edit', me, { status: post.status as PostStatus, authorId: post.authorId }) ? post : null;
}

export async function startBlogUpload(postId: string, file: { size: number; type: string }): Promise<ActionResult<{ url: string; key: string }>> {
  if (!(await editablePost(postId))) return fail("You can't add photos to this post.");
  return startPhotoUpload('blog', file);
}

export async function finishBlogUpload(postId: string, key: string): Promise<ActionResult<{ path: string; src600: string; src1200: string }>> {
  if (!Id.safeParse(key).success) return INVALID;
  if (!(await editablePost(postId))) return fail("You can't add photos to this post.");
  const path = `blog/${postId}/${randomUUID()}`;
  const stored = await storePhoto('blog', key, path);
  if (!stored.ok) return stored;
  return { ok: true, path, src600: productImageUrl(env.SUPABASE_URL, path, 600), src1200: productImageUrl(env.SUPABASE_URL, path, 1200) };
}
