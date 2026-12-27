'use server';
import { randomUUID } from 'node:crypto';
import { asc, count, eq, max } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db, t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { INVALID, fail, type ActionResult } from '@/lib/action';
import { remove } from '@/lib/storage';
import { descPhotoPath, descPhotoUrl } from './desc-photos';
import { startPhotoUpload, storePhoto } from './photo-store';
import { MAX_IMAGES_PER_PRODUCT, photoFiles } from './photos';

// Product photos, through the shared pipeline in photo-store.ts.

const p = t.productsInJaimini;
const img = t.productImagesInJaimini;
const Id = z.uuid();

export async function startImageUpload(productId: string, file: { size: number; type: string }): Promise<ActionResult<{ url: string; key: string }>> {
  await requireStaff('products.edit');
  if (!Id.safeParse(productId).success) return INVALID;
  const [{ n }] = await db.select({ n: count() }).from(img).where(eq(img.productId, productId));
  if (n >= MAX_IMAGES_PER_PRODUCT) return fail(`A product can have up to ${MAX_IMAGES_PER_PRODUCT} photos.`);
  return startPhotoUpload('products', file);
}

export async function finishImageUpload(productId: string, key: string): Promise<ActionResult> {
  const me = await requireStaff('products.edit');
  if (!Id.safeParse(productId).success || !Id.safeParse(key).success) return INVALID;
  const [product] = await db.select({ id: p.id }).from(p).where(eq(p.id, productId));
  if (!product) return fail('This product no longer exists.');
  const imageId = randomUUID();
  const path = `${productId}/${imageId}`;
  const stored = await storePhoto('products', key, path);
  if (!stored.ok) return stored;
  await withActor(me, async (tx) => {
    const [{ top }] = await tx.select({ top: max(img.sort) }).from(img).where(eq(img.productId, productId));
    await tx.insert(img).values({ id: imageId, productId, path, width: stored.width, height: stored.height, sort: (top ?? -1) + 1 });
  });
  revalidatePath(`/products/${productId}`, 'layout');
  return { ok: true };
}

export async function deleteImage(imageId: string): Promise<ActionResult> {
  const me = await requireStaff('products.edit');
  if (!Id.safeParse(imageId).success) return INVALID;
  const [row] = await withActor(me, (tx) => tx.delete(img).where(eq(img.id, imageId)).returning({ path: img.path, productId: img.productId }));
  if (!row) return fail('Photo not found.');
  await remove('jaimini-products', photoFiles(row.path)).catch(() => {});
  revalidatePath(`/products/${row.productId}`, 'layout');
  return { ok: true };
}

/** Moves a photo to the front: the first photo is the one shown on product cards. */
export async function makeMainImage(imageId: string): Promise<ActionResult> {
  const me = await requireStaff('products.edit');
  if (!Id.safeParse(imageId).success) return INVALID;
  const productId = await withActor(me, async (tx) => {
    const [target] = await tx.select({ productId: img.productId }).from(img).where(eq(img.id, imageId));
    if (!target) return null;
    const all = await tx.select({ id: img.id }).from(img).where(eq(img.productId, target.productId)).orderBy(asc(img.sort), asc(img.createdAt));
    const order = [imageId, ...all.map((a) => a.id).filter((x) => x !== imageId)];
    for (const [i, id] of order.entries()) await tx.update(img).set({ sort: i }).where(eq(img.id, id));
    return target.productId;
  });
  if (!productId) return fail('Photo not found.');
  revalidatePath(`/products/${productId}`, 'layout');
  return { ok: true };
}

/** A photo for inside the Description (a size chart, say). It is kept once the product is saved with it in the text. */
export async function startDescPhotoUpload(productId: string, file: { size: number; type: string }): Promise<ActionResult<{ url: string; key: string }>> {
  await requireStaff('products.edit');
  if (!Id.safeParse(productId).success) return INVALID;
  return startPhotoUpload('products', file);
}

export async function finishDescPhotoUpload(productId: string, key: string): Promise<ActionResult<{ src: string }>> {
  await requireStaff('products.edit');
  if (!Id.safeParse(productId).success || !Id.safeParse(key).success) return INVALID;
  const [product] = await db.select({ archivedAt: p.archivedAt }).from(p).where(eq(p.id, productId));
  if (!product || product.archivedAt) return fail('This product is archived or no longer exists.');
  const path = descPhotoPath(productId, randomUUID());
  const stored = await storePhoto('products', key, path);
  if (!stored.ok) return stored;
  return { ok: true, src: descPhotoUrl(path) };
}
