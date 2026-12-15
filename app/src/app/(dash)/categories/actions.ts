'use server';
import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { t, withActor } from '@/db';
import { requireStaff } from '@/lib/dal';

type Result = { ok: true } | { ok: false; error: string };
const c = t.categoriesInJaimini;
const sc = t.subcategoriesInJaimini;
const Name = z.string().trim().min(1, 'Enter a name.').max(80);
const Text = (max: number) => z.string().trim().max(max).transform((v) => v || null);

const code = (e: unknown) => ((e as { cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code);

// New categories are not added here: each one also needs a page and icon on the website,
// so that is a developer change. Staff can rename, describe, reorder, hide and manage subcategories.
export async function updateCategory(id: string, input: { name: string; nameNe: string; description: string; isActive: boolean; sort: number }): Promise<Result> {
  const me = await requireStaff('categories.manage');
  const v = z
    .object({ id: z.uuid(), name: Name, nameNe: Text(80), description: Text(300), isActive: z.boolean(), sort: z.number().int().min(0).max(999) })
    .safeParse({ id, ...input });
  if (!v.success) return { ok: false, error: v.error.issues[0].message };
  const { id: _id, ...set } = v.data;
  const rows = await withActor(me, (tx) => tx.update(c).set(set).where(eq(c.id, v.data.id)).returning({ id: c.id }));
  revalidatePath('/categories');
  return rows.length ? { ok: true } : { ok: false, error: 'Category not found.' };
}

export async function addSubcategory(categoryId: string, name: string): Promise<Result> {
  const me = await requireStaff('categories.manage');
  const v = z.object({ categoryId: z.uuid(), name: Name }).safeParse({ categoryId, name });
  if (!v.success) return { ok: false, error: v.error.issues[0].message };
  try {
    await withActor(me, (tx) => tx.insert(sc).values({ ...v.data, sort: 999 }));
  } catch (e) {
    if (code(e) === '23505') return { ok: false, error: 'That subcategory already exists.' };
    if (code(e) === '23503') return { ok: false, error: 'Category not found.' };
    throw e;
  }
  revalidatePath('/categories');
  return { ok: true };
}

export async function renameSubcategory(id: string, name: string): Promise<Result> {
  const me = await requireStaff('categories.manage');
  const v = z.object({ id: z.uuid(), name: Name }).safeParse({ id, name });
  if (!v.success) return { ok: false, error: v.error.issues[0].message };
  try {
    await withActor(me, (tx) => tx.update(sc).set({ name: v.data.name }).where(eq(sc.id, v.data.id)));
  } catch (e) {
    if (code(e) === '23505') return { ok: false, error: 'That subcategory already exists.' };
    throw e;
  }
  revalidatePath('/categories');
  return { ok: true };
}

/** Products in it simply lose the subcategory (they stay in the category). */
export async function deleteSubcategory(id: string): Promise<Result> {
  const me = await requireStaff('categories.manage');
  if (!z.uuid().safeParse(id).success) return { ok: false, error: 'Invalid request.' };
  await withActor(me, (tx) => tx.delete(sc).where(and(eq(sc.id, id))));
  revalidatePath('/categories');
  return { ok: true };
}
