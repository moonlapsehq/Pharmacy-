'use server';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { startPhotoUpload, storePhoto } from '@/features/products/photo-store';
import { photoFiles } from '@/features/products/photos';
import { INVALID, fail, type ActionResult } from '@/lib/action';
import { remove } from '@/lib/storage';

// A category's one photo, through the shared photo pipeline (photo-store.ts): jaimini-products/categories/<id>/<uuid>.

const c = t.categoriesInJaimini;
const Id = z.uuid();
const refresh = () => revalidatePath('/categories', 'layout');

/** Sets the photo (null takes it off) and returns the one it replaced. */
async function setPhoto(me: Awaited<ReturnType<typeof requireStaff>>, id: string, path: string | null) {
  return withActor(me, async (tx) => {
    const [row] = await tx.select({ old: c.imagePath }).from(c).where(eq(c.id, id)).for('update');
    if (!row) return { found: false as const };
    await tx.update(c).set({ imagePath: path }).where(eq(c.id, id));
    return { found: true as const, old: row.old };
  });
}

export async function startCategoryUpload(id: string, file: { size: number; type: string }): Promise<ActionResult<{ url: string; key: string }>> {
  await requireStaff('categories.manage');
  if (!Id.safeParse(id).success) return INVALID;
  return startPhotoUpload('categories', file);
}

/** Stores the uploaded photo, replacing (and deleting) the one the category had. */
export async function finishCategoryUpload(id: string, key: string): Promise<ActionResult> {
  const me = await requireStaff('categories.manage');
  if (!Id.safeParse(id).success || !Id.safeParse(key).success) return INVALID;
  const path = `categories/${id}/${randomUUID()}`;
  const stored = await storePhoto('categories', key, path);
  if (!stored.ok) return stored;
  const r = await setPhoto(me, id, path);
  if (!r.found) {
    await remove('jaimini-products', photoFiles(path)).catch(() => {});
    return fail('Category not found.');
  }
  if (r.old) await remove('jaimini-products', photoFiles(r.old)).catch(() => {});
  refresh();
  return { ok: true };
}

export async function removeCategoryPhoto(id: string): Promise<ActionResult> {
  const me = await requireStaff('categories.manage');
  if (!Id.safeParse(id).success) return INVALID;
  const r = await setPhoto(me, id, null);
  if (!r.found) return fail('Category not found.');
  if (r.old) await remove('jaimini-products', photoFiles(r.old)).catch(() => {});
  refresh();
  return { ok: true };
}
