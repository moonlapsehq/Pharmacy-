'use server';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { FOREIGN_KEY_VIOLATION, INVALID, UNIQUE_VIOLATION, fail, firstIssue, pgError, type ActionResult } from '@/lib/action';
import { remove } from '@/lib/storage';
import { descPhotoProblem, dropAllDescPhotos, dropRemovedDescPhotos } from './desc-photos';
import { photoFiles } from './photos';
import { ProductInput, productValues, type ProductInput as ProductInputType } from './schema';

const p = t.productsInJaimini;
const img = t.productImagesInJaimini;
const sc = t.subcategoriesInJaimini;
const Id = z.uuid();

/** Adds a product (id null) or saves changes to one. Archived products can't be edited. */
export async function saveProduct(id: string | null, input: ProductInputType): Promise<ActionResult<{ id: string }>> {
  const me = await requireStaff('products.edit');
  if (id !== null && !Id.safeParse(id).success) return INVALID;
  const parsed = ProductInput.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const values = productValues(parsed.data);
  const photoProblem = descPhotoProblem(id, values.shortDesc ?? '', values.usage ?? '');
  if (photoProblem) return fail(photoProblem);
  let oldDesc = '';

  try {
    const result = await withActor(me, async (tx): Promise<ActionResult<{ id: string }>> => {
      if (values.subcategoryId) {
        const [sub] = await tx.select({ categoryId: sc.categoryId }).from(sc).where(eq(sc.id, values.subcategoryId));
        if (sub?.categoryId !== values.categoryId) return fail('That subcategory is not in the chosen category.');
      }
      if (id === null) {
        const [row] = await tx.insert(p).values(values).returning({ id: p.id });
        return { ok: true, id: row.id };
      }
      const [before] = await tx.select({ shortDesc: p.shortDesc }).from(p).where(eq(p.id, id)).for('update');
      oldDesc = before?.shortDesc ?? '';
      const rows = await tx.update(p).set(values).where(and(eq(p.id, id), isNull(p.archivedAt))).returning({ id: p.id });
      return rows.length ? { ok: true, id } : fail('This product is archived or no longer exists.');
    });
    if (result.ok) {
      await dropRemovedDescPhotos(oldDesc, values.shortDesc ?? '');
      revalidatePath('/products', 'layout');
    }
    return result;
  } catch (e) {
    const { code, constraint } = pgError(e);
    if (code === UNIQUE_VIOLATION && constraint?.includes('sku')) return fail('Another product already uses this SKU.');
    if (code === UNIQUE_VIOLATION && constraint?.includes('slug')) return fail('Another product has the same name and SKU.');
    if (code === FOREIGN_KEY_VIOLATION) return fail('That category no longer exists. Reload the page.');
    throw e;
  }
}

const StateChange = z.object({ ids: z.array(Id).min(1).max(200), op: z.enum(['publish', 'unpublish', 'archive', 'restore']) });
export type StateOp = z.infer<typeof StateChange>['op'];

/** Show, hide, archive or restore products (one or many). Returns how many actually changed. */
export async function setProductsState(ids: string[], op: StateOp): Promise<ActionResult<{ changed: number }>> {
  const me = await requireStaff('products.edit');
  const parsed = StateChange.safeParse({ ids, op });
  if (!parsed.success) return INVALID;
  const changed = await withActor(me, async (tx) => {
    const these = inArray(p.id, parsed.data.ids);
    const res =
      parsed.data.op === 'publish'
        ? await tx.update(p).set({ published: true }).where(and(these, isNull(p.archivedAt), eq(p.published, false))).returning({ id: p.id })
        : parsed.data.op === 'unpublish'
          ? await tx.update(p).set({ published: false }).where(and(these, eq(p.published, true))).returning({ id: p.id })
          : parsed.data.op === 'archive'
            ? await tx.update(p).set({ published: false, archivedAt: new Date() }).where(and(these, isNull(p.archivedAt))).returning({ id: p.id })
            : await tx.update(p).set({ archivedAt: null }).where(and(these, isNotNull(p.archivedAt))).returning({ id: p.id });
    return res.length;
  });
  revalidatePath('/products', 'layout');
  return { ok: true, changed };
}

/** Owner only, and only for archived products. Photos are deleted from storage too. */
export async function deleteProduct(id: string): Promise<ActionResult> {
  const me = await requireStaff('products.delete');
  if (!Id.safeParse(id).success) return INVALID;
  const paths = await withActor(me, async (tx) => {
    const images = await tx.select({ path: img.path }).from(img).where(eq(img.productId, id));
    const rows = await tx.delete(p).where(and(eq(p.id, id), isNotNull(p.archivedAt))).returning({ id: p.id });
    return rows.length ? images.map((i) => i.path) : null;
  });
  if (paths === null) return fail('Archive the product before deleting it.');
  await remove('jaimini-products', paths.flatMap(photoFiles)).catch(() => {});
  await dropAllDescPhotos(id);
  revalidatePath('/products', 'layout');
  return { ok: true };
}
