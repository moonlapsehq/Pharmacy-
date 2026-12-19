'use server';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { percent } from '@/features/products/schema';
import { INVALID, fail, firstIssue, type ActionResult } from '@/lib/action';
import { DiscountSettingsInput } from './schema';

const refresh = () => revalidatePath('/', 'layout');

/** The standard member discount for every product, and whether prescription medicines get it. */
export async function saveDiscountSettings(input: DiscountSettingsInput): Promise<ActionResult> {
  const me = await requireStaff('categories.manage');
  const v = DiscountSettingsInput.safeParse(input);
  if (!v.success) return fail(firstIssue(v.error));
  await withActor(me, (tx) => tx.update(t.settingsInJaimini).set({ memberDiscountPct: v.data.standardPct!, memberDiscountOnRx: v.data.onRx }));
  refresh();
  return { ok: true };
}

/** A category's own member discount (null: use the standard one). */
export async function setCategoryDiscount(categoryId: string, pct: string | null): Promise<ActionResult> {
  const me = await requireStaff('categories.manage');
  if (!z.uuid().safeParse(categoryId).success) return INVALID;
  const v = percent.safeParse(pct);
  if (!v.success) return fail(firstIssue(v.error));
  const c = t.categoriesInJaimini;
  const rows = await withActor(me, (tx) => tx.update(c).set({ memberDiscountPct: v.data }).where(eq(c.id, categoryId)).returning({ id: c.id }));
  if (!rows.length) return fail('Category not found.');
  refresh();
  return { ok: true };
}
