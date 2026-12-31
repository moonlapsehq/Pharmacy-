'use server';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { FOREIGN_KEY_VIOLATION, INVALID, UNIQUE_VIOLATION, fail, firstIssue, pgError, type ActionResult } from '@/lib/action';
import { CouponInput, type CouponFormValues } from './coupons';

const c = t.couponsInJaimini;
const Id = z.uuid();

/** Owner only: adds a coupon (id null) or changes one. Orders already placed keep their discount. */
export async function saveCoupon(id: string | null, input: CouponFormValues): Promise<ActionResult> {
  const me = await requireStaff('coupons.manage');
  if (id !== null && !Id.safeParse(id).success) return INVALID;
  const parsed = CouponInput.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  try {
    const rows = await withActor(me, (tx) =>
      id === null ? tx.insert(c).values(parsed.data).returning({ id: c.id }) : tx.update(c).set(parsed.data).where(eq(c.id, id)).returning({ id: c.id })
    );
    if (!rows.length) return fail('This coupon no longer exists.');
  } catch (e) {
    if (pgError(e).code === UNIQUE_VIOLATION) return fail('Another coupon already uses this code.');
    throw e;
  }
  revalidatePath('/coupons', 'layout');
  return { ok: true };
}

/** Owner only, and only a coupon nobody has used: used ones are switched off instead. */
export async function deleteCoupon(id: string): Promise<ActionResult> {
  const me = await requireStaff('coupons.manage');
  if (!Id.safeParse(id).success) return INVALID;
  try {
    await withActor(me, (tx) => tx.delete(c).where(eq(c.id, id)));
  } catch (e) {
    // 23001: Postgres 18's own code for "on delete restrict"; older versions say 23503.
    if (['23001', FOREIGN_KEY_VIOLATION].includes(pgError(e).code ?? '')) return fail('A customer has used this coupon, so it can only be switched off.');
    throw e;
  }
  revalidatePath('/coupons', 'layout');
  return { ok: true };
}
