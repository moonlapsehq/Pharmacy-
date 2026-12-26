'use server';
import { eq, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { FOREIGN_KEY_VIOLATION, INVALID, UNIQUE_VIOLATION, fail, firstIssue, pgError, type ActionResult } from '@/lib/action';
import { photoFiles } from '@/features/products/photos';
import { slugify } from '@/features/products/schema';
import { remove } from '@/lib/storage';
import { CategoryInput, SubcategoryName, type CategoryInput as CategoryInputType } from './schema';

const c = t.categoriesInJaimini;
const sc = t.subcategoriesInJaimini;
const Id = z.uuid();
const TAKEN = 'A category with that name already exists.';
const DUPLICATE = 'That subcategory already exists in this category.';

const refresh = () => revalidatePath('/categories', 'layout');

/** Starts hidden, last in order, so it only reaches the website once someone shows it. */
export async function addCategory(name: string): Promise<ActionResult<{ id: string }>> {
  const me = await requireStaff('categories.manage');
  const v = SubcategoryName.safeParse(name);
  if (!v.success) return fail(firstIssue(v.error));
  const slug = slugify(v.data).slice(0, 60).replace(/-+$/, '');
  if (!slug) return fail('Use English letters or numbers in the name. You can add the Nepali name after.');
  try {
    const [row] = await withActor(me, (tx) =>
      tx
        .insert(c)
        .values({ name: v.data, slug, isActive: false, sort: sql`(select least(coalesce(max(sort), 0) + 1, 999) from jaimini.categories)` })
        .returning({ id: c.id }),
    );
    refresh();
    return { ok: true, id: row.id };
  } catch (e) {
    if (pgError(e).code === UNIQUE_VIOLATION) return fail(TAKEN);
    throw e;
  }
}

/** Only an empty category: products (archived ones too) block it, its subcategories go with it. */
export async function deleteCategory(id: string): Promise<ActionResult> {
  const me = await requireStaff('categories.manage');
  if (!Id.safeParse(id).success) return INVALID;
  let photo: string | null | undefined;
  try {
    [{ photo } = { photo: null }] = await withActor(me, (tx) => tx.delete(c).where(eq(c.id, id)).returning({ photo: c.imagePath }));
  } catch (e) {
    if (pgError(e).code === FOREIGN_KEY_VIOLATION) return fail('It still has products, archived ones included. Move them to another category first.');
    throw e;
  }
  if (photo) await remove('jaimini-products', photoFiles(photo)).catch(() => {});
  refresh();
  return { ok: true };
}

export async function updateCategory(id: string, input: CategoryInputType): Promise<ActionResult> {
  const me = await requireStaff('categories.manage');
  if (!Id.safeParse(id).success) return INVALID;
  const v = CategoryInput.safeParse(input);
  if (!v.success) return fail(firstIssue(v.error));
  try {
    const rows = await withActor(me, (tx) => tx.update(c).set(v.data).where(eq(c.id, id)).returning({ id: c.id }));
    if (!rows.length) return fail('Category not found.');
  } catch (e) {
    if (pgError(e).code === UNIQUE_VIOLATION) return fail(TAKEN);
    throw e;
  }
  refresh();
  return { ok: true };
}

export async function addSubcategory(categoryId: string, name: string): Promise<ActionResult> {
  const me = await requireStaff('categories.manage');
  if (!Id.safeParse(categoryId).success) return INVALID;
  const v = SubcategoryName.safeParse(name);
  if (!v.success) return fail(firstIssue(v.error));
  try {
    await withActor(me, (tx) => tx.insert(sc).values({ categoryId, name: v.data, sort: 999 }));
  } catch (e) {
    const { code } = pgError(e);
    if (code === UNIQUE_VIOLATION) return fail(DUPLICATE);
    if (code === FOREIGN_KEY_VIOLATION) return fail('Category not found.');
    throw e;
  }
  refresh();
  return { ok: true };
}

export async function renameSubcategory(id: string, name: string): Promise<ActionResult> {
  const me = await requireStaff('categories.manage');
  if (!Id.safeParse(id).success) return INVALID;
  const v = SubcategoryName.safeParse(name);
  if (!v.success) return fail(firstIssue(v.error));
  try {
    const rows = await withActor(me, (tx) => tx.update(sc).set({ name: v.data }).where(eq(sc.id, id)).returning({ id: sc.id }));
    if (!rows.length) return fail('Subcategory not found.');
  } catch (e) {
    if (pgError(e).code === UNIQUE_VIOLATION) return fail(DUPLICATE);
    throw e;
  }
  refresh();
  return { ok: true };
}

/** Products in it simply lose the subcategory (they stay in the category). */
export async function deleteSubcategory(id: string): Promise<ActionResult> {
  const me = await requireStaff('categories.manage');
  if (!Id.safeParse(id).success) return INVALID;
  await withActor(me, (tx) => tx.delete(sc).where(eq(sc.id, id)));
  refresh();
  return { ok: true };
}
