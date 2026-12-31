import 'server-only';
import { and, desc, eq, gt, isNull, or, sql } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { db, t } from '@/db';
import { COUPON_PROBLEM, couponStatus } from './coupons';

const c = t.couponsInJaimini;
type Coupon = typeof c.$inferSelect;

const USES = sql<number>`(select count(*)::int from jaimini.coupon_uses u where u.coupon_id = "jaimini"."coupons"."id" and u.released_at is null)`;
const GIVEN = sql<string>`(select coalesce(sum(o.coupon_discount), 0)::text from jaimini.coupon_uses u join jaimini.member_orders o on o.id = u.order_id where u.coupon_id = "jaimini"."coupons"."id" and u.released_at is null)`;

export async function listCoupons() {
  const now = new Date();
  const rows = await db.select({ coupon: c, uses: USES, given: GIVEN }).from(c).orderBy(desc(c.createdAt));
  return rows.map((r) => ({ ...r.coupon, uses: r.uses, given: Number(r.given), status: couponStatus(r.coupon, r.uses, now) }));
}

export async function couponOr404(id: string) {
  if (!z.uuid().safeParse(id).success) notFound();
  const [row] = await db.select({ coupon: c, uses: USES }).from(c).where(eq(c.id, id));
  if (!row) notFound();
  return { ...row.coupon, uses: row.uses, status: couponStatus(row.coupon, row.uses, new Date()) };
}

/** What the website needs to show a coupon and preview its discount. */
export const serializeCoupon = (x: Coupon) => ({
  code: x.code,
  name: x.name,
  kind: x.kind,
  value: x.value,
  maxDiscount: x.maxDiscount,
  minOrder: x.minOrder,
  firstOrderOnly: x.firstOrderOnly,
  startsAt: x.startsAt?.toISOString() ?? null,
  endsAt: x.endsAt?.toISOString() ?? null,
});

const SHOWN = and(eq(c.isPublic, true), eq(c.active, true), or(isNull(c.endsAt), gt(c.endsAt, sql`now()`)), or(isNull(c.maxUses), sql`${USES} < ${c.maxUses}`));

/** For the website build: coupons shown to everyone, also ones that start later. Never a private code. */
export async function websiteCoupons() {
  return (await db.select().from(c).where(SHOWN).orderBy(desc(c.createdAt)).limit(10)).map(serializeCoupon);
}

/** The shown coupons this member can use right now. */
export async function memberCoupons(memberId: string) {
  const rows = await db.select().from(c).where(and(SHOWN, sql`jaimini.coupon_problem(${c.id}, ${memberId}::uuid, null, null) is null`)).orderBy(desc(c.createdAt)).limit(10);
  return rows.map(serializeCoupon);
}

/** A code the member typed: the coupon, or why it can't be used. */
export async function checkCoupon(code: string, memberId: string): Promise<{ ok: true; coupon: ReturnType<typeof serializeCoupon> } | { ok: false; error: string }> {
  const [row] = await db.select({ coupon: c, problem: sql<string | null>`jaimini.coupon_problem(${c.id}, ${memberId}::uuid, null, null)` }).from(c).where(eq(c.code, code));
  if (!row || row.problem) return { ok: false, error: COUPON_PROBLEM[row?.problem ?? 'off'] ?? COUPON_PROBLEM.off };
  return { ok: true, coupon: serializeCoupon(row.coupon) };
}
