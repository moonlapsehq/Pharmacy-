'use server';
import { randomUUID } from 'node:crypto';
import { asc, count, eq, max } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db, t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { INVALID, fail, type ActionResult } from '@/lib/action';
import { download, remove, signedUploadUrl, TooLarge, upload } from '@/lib/storage';
import { BadImage, makeProductImages } from './image-processing';
import { MAX_IMAGES_PER_PRODUCT, PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_TYPES, photoFiles } from './photos';

// Photos: the browser uploads straight to the private "incoming" bucket, then the server checks
// the real file, makes clean WebP copies for the website and deletes the raw upload.

const p = t.productsInJaimini;
const img = t.productImagesInJaimini;
const Id = z.uuid();
const TOO_BIG = 'The photo is bigger than 10 MB.';

export async function startImageUpload(productId: string, file: { size: number; type: string }): Promise<ActionResult<{ url: string; key: string }>> {
  await requireStaff('products.edit');
  const parsed = z.object({ productId: Id, size: z.number().int().positive(), type: z.string() }).safeParse({ productId, ...file });
  if (!parsed.success) return INVALID;
  if (!(PRODUCT_IMAGE_TYPES as readonly string[]).includes(parsed.data.type)) return fail('Use a JPG, PNG or WebP photo.');
  if (parsed.data.size > PRODUCT_IMAGE_MAX_BYTES) return fail(TOO_BIG);
  const [{ n }] = await db.select({ n: count() }).from(img).where(eq(img.productId, productId));
  if (n >= MAX_IMAGES_PER_PRODUCT) return fail(`A product can have up to ${MAX_IMAGES_PER_PRODUCT} photos.`);
  const key = randomUUID();
  return { ok: true, key, url: await signedUploadUrl('jaimini-incoming', `products/${key}`) };
}

export async function finishImageUpload(productId: string, key: string): Promise<ActionResult> {
  const me = await requireStaff('products.edit');
  if (!Id.safeParse(productId).success || !Id.safeParse(key).success) return INVALID;
  const incoming = `products/${key}`;
  try {
    const raw = await download('jaimini-incoming', incoming, PRODUCT_IMAGE_MAX_BYTES);
    const sizes = await makeProductImages(raw);
    const [product] = await db.select({ id: p.id }).from(p).where(eq(p.id, productId));
    if (!product) return fail('This product no longer exists.');
    const imageId = randomUUID();
    const path = `${productId}/${imageId}`;
    await upload('jaimini-products', `${path}-600.webp`, sizes[600].data, 'image/webp');
    await upload('jaimini-products', `${path}-1200.webp`, sizes[1200].data, 'image/webp');
    await withActor(me, async (tx) => {
      const [{ top }] = await tx.select({ top: max(img.sort) }).from(img).where(eq(img.productId, productId));
      await tx.insert(img).values({ id: imageId, productId, path, width: sizes[1200].width, height: sizes[1200].height, sort: (top ?? -1) + 1 });
    });
    revalidatePath(`/products/${productId}`, 'layout');
    return { ok: true };
  } catch (e) {
    if (e instanceof BadImage) return fail(e.message);
    if (e instanceof TooLarge) return fail(TOO_BIG);
    throw e;
  } finally {
    await remove('jaimini-incoming', [incoming]).catch(() => {}); // never keep raw uploads
  }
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
