'use server';
import { randomUUID } from 'node:crypto';
import { and, asc, count, eq, inArray, isNotNull, isNull, max } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db, t, withActor } from '@/db';
import { productSlug, ProductInput } from '@/lib/catalog';
import { requireStaff } from '@/lib/dal';
import { BadImage, makeProductImages } from '@/lib/images';
import { MAX_IMAGES_PER_PRODUCT, PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_TYPES } from '@/lib/product-images';
import { download, remove, signedUploadUrl, TooLarge, upload } from '@/lib/storage';

type Fail = { ok: false; error: string };
const p = t.productsInJaimini;
const img = t.productImagesInJaimini;
const Id = z.uuid();

function pgError(e: unknown): { code?: string; constraint?: string } {
  const err = (e as { cause?: unknown })?.cause ?? e;
  return { code: (err as { code?: string })?.code, constraint: (err as { constraint_name?: string })?.constraint_name };
}

export async function saveProduct(id: string | null, input: ProductInput): Promise<{ ok: true; id: string } | Fail> {
  const me = await requireStaff('products.edit');
  if (id !== null && !Id.safeParse(id).success) return { ok: false, error: 'Invalid request.' };
  const parsed = ProductInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;

  try {
    return await withActor(me, async (tx) => {
      // The subcategory must belong to the chosen category.
      if (v.subcategoryId) {
        const [sub] = await tx.select({ categoryId: t.subcategoriesInJaimini.categoryId }).from(t.subcategoriesInJaimini).where(eq(t.subcategoriesInJaimini.id, v.subcategoryId));
        if (sub?.categoryId !== v.categoryId) return { ok: false, error: 'That subcategory is not in the chosen category.' } as const;
      }
      const values = {
        sku: v.sku,
        slug: productSlug(v.name, v.sku),
        name: v.name,
        brand: v.brand,
        categoryId: v.categoryId,
        subcategoryId: v.subcategoryId,
        pack: v.pack,
        price: v.price,
        mrp: v.mrp,
        shortDesc: v.shortDesc,
        usage: v.usage,
        storage: v.storage,
        complianceNote: v.complianceNote,
        published: v.published,
        featured: v.featured,
        bestseller: v.bestseller,
        newArrival: v.newArrival,
        specialOffer: v.specialOffer,
        rxRequired: v.rxRequired,
        discountEligible: v.discountEligible,
      };
      if (id === null) {
        const [row] = await tx.insert(p).values(values).returning({ id: p.id });
        return { ok: true, id: row.id } as const;
      }
      const rows = await tx.update(p).set(values).where(and(eq(p.id, id), isNull(p.archivedAt))).returning({ id: p.id });
      if (!rows.length) return { ok: false, error: 'This product is archived or no longer exists.' } as const;
      revalidatePath('/products');
      return { ok: true, id } as const;
    });
  } catch (e) {
    const { code, constraint } = pgError(e);
    if (code === '23505' && constraint?.includes('sku')) return { ok: false, error: 'Another product already uses this SKU.' };
    if (code === '23505' && constraint?.includes('slug')) return { ok: false, error: 'Another product has the same name and SKU.' };
    if (code === '23503') return { ok: false, error: 'That category no longer exists. Reload the page.' };
    throw e;
  }
}

const Op = z.enum(['publish', 'unpublish', 'archive', 'restore']);

export async function setProductsState(ids: string[], op: string): Promise<{ ok: true; changed: number } | Fail> {
  const me = await requireStaff('products.edit');
  const parsed = z.object({ ids: z.array(Id).min(1).max(200), op: Op }).safeParse({ ids, op });
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  const changed = await withActor(me, async (tx) => {
    const where = inArray(p.id, parsed.data.ids);
    const res =
      parsed.data.op === 'publish'
        ? await tx.update(p).set({ published: true }).where(and(where, isNull(p.archivedAt), eq(p.published, false))).returning({ id: p.id })
        : parsed.data.op === 'unpublish'
          ? await tx.update(p).set({ published: false }).where(and(where, eq(p.published, true))).returning({ id: p.id })
          : parsed.data.op === 'archive'
            ? await tx.update(p).set({ published: false, archivedAt: new Date() }).where(and(where, isNull(p.archivedAt))).returning({ id: p.id })
            : await tx.update(p).set({ archivedAt: null }).where(and(where, isNotNull(p.archivedAt))).returning({ id: p.id });
    return res.length;
  });
  revalidatePath('/products');
  return { ok: true, changed };
}

/** Owner only, and only for archived products. Photos are deleted from storage too. */
export async function deleteProduct(id: string): Promise<{ ok: true } | Fail> {
  const me = await requireStaff('products.delete');
  if (!Id.safeParse(id).success) return { ok: false, error: 'Invalid request.' };
  const paths = await withActor(me, async (tx) => {
    const images = await tx.select({ path: img.path }).from(img).where(eq(img.productId, id));
    const rows = await tx.delete(p).where(and(eq(p.id, id), isNotNull(p.archivedAt))).returning({ id: p.id });
    return rows.length ? images.map((i) => i.path) : null;
  });
  if (paths === null) return { ok: false, error: 'Archive the product before deleting it.' };
  await remove('jaimini-products', paths.flatMap((x) => [`${x}-600.webp`, `${x}-1200.webp`])).catch(() => {});
  revalidatePath('/products');
  return { ok: true };
}

// --- Photos: browser uploads straight to the private "incoming" bucket, then the server checks it. ---

export async function startImageUpload(productId: string, file: { size: number; type: string }): Promise<{ ok: true; url: string; key: string } | Fail> {
  await requireStaff('products.edit');
  const parsed = z
    .object({ productId: Id, size: z.number().int().positive(), type: z.string() })
    .safeParse({ productId, ...file });
  if (!parsed.success) return { ok: false, error: 'Invalid request.' };
  if (!(PRODUCT_IMAGE_TYPES as readonly string[]).includes(parsed.data.type)) return { ok: false, error: 'Use a JPG, PNG or WebP photo.' };
  if (parsed.data.size > PRODUCT_IMAGE_MAX_BYTES) return { ok: false, error: 'The photo is bigger than 10 MB.' };
  const [{ n }] = await db.select({ n: count() }).from(img).where(eq(img.productId, productId));
  if (n >= MAX_IMAGES_PER_PRODUCT) return { ok: false, error: `A product can have up to ${MAX_IMAGES_PER_PRODUCT} photos.` };
  const key = randomUUID();
  return { ok: true, key, url: await signedUploadUrl('jaimini-incoming', `products/${key}`) };
}

export async function finishImageUpload(productId: string, key: string): Promise<{ ok: true } | Fail> {
  const me = await requireStaff('products.edit');
  if (!Id.safeParse(productId).success || !Id.safeParse(key).success) return { ok: false, error: 'Invalid request.' };
  const incoming = `products/${key}`;
  try {
    const raw = await download('jaimini-incoming', incoming, PRODUCT_IMAGE_MAX_BYTES);
    const sizes = await makeProductImages(raw);
    const [product] = await db.select({ id: p.id }).from(p).where(eq(p.id, productId));
    if (!product) return { ok: false, error: 'This product no longer exists.' };
    const imageId = randomUUID();
    const path = `${productId}/${imageId}`;
    await upload('jaimini-products', `${path}-600.webp`, sizes[600].data, 'image/webp');
    await upload('jaimini-products', `${path}-1200.webp`, sizes[1200].data, 'image/webp');
    await withActor(me, async (tx) => {
      const [{ top }] = await tx.select({ top: max(img.sort) }).from(img).where(eq(img.productId, productId));
      await tx.insert(img).values({ id: imageId, productId, path, width: sizes[1200].width, height: sizes[1200].height, sort: (top ?? -1) + 1 });
    });
    revalidatePath(`/products/${productId}`);
    return { ok: true };
  } catch (e) {
    if (e instanceof BadImage) return { ok: false, error: e.message };
    if (e instanceof TooLarge) return { ok: false, error: 'The photo is bigger than 10 MB.' };
    throw e;
  } finally {
    await remove('jaimini-incoming', [incoming]).catch(() => {}); // never keep raw uploads
  }
}

export async function deleteImage(imageId: string): Promise<{ ok: true } | Fail> {
  const me = await requireStaff('products.edit');
  if (!Id.safeParse(imageId).success) return { ok: false, error: 'Invalid request.' };
  const [row] = await withActor(me, (tx) => tx.delete(img).where(eq(img.id, imageId)).returning({ path: img.path, productId: img.productId }));
  if (!row) return { ok: false, error: 'Photo not found.' };
  await remove('jaimini-products', [`${row.path}-600.webp`, `${row.path}-1200.webp`]).catch(() => {});
  revalidatePath(`/products/${row.productId}`);
  return { ok: true };
}

/** Moves a photo to the front: the first photo is the one shown on product cards. */
export async function makeMainImage(imageId: string): Promise<{ ok: true } | Fail> {
  const me = await requireStaff('products.edit');
  if (!Id.safeParse(imageId).success) return { ok: false, error: 'Invalid request.' };
  return withActor(me, async (tx) => {
    const [target] = await tx.select({ productId: img.productId }).from(img).where(eq(img.id, imageId));
    if (!target) return { ok: false, error: 'Photo not found.' } as const;
    const all = await tx.select({ id: img.id }).from(img).where(eq(img.productId, target.productId)).orderBy(asc(img.sort), asc(img.createdAt));
    const order = [imageId, ...all.map((a) => a.id).filter((x) => x !== imageId)];
    for (const [i, id] of order.entries()) await tx.update(img).set({ sort: i }).where(eq(img.id, id));
    revalidatePath(`/products/${target.productId}`);
    return { ok: true } as const;
  });
}
