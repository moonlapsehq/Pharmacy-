import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, t } from '@/db';
import { COUPON_PROBLEM, couponForOrder, normalizeCode } from '@/features/coupons/coupons';
import { getDiscountRules } from '@/features/discounts/queries';
import { rewardForOrder } from '@/features/lucky-draw/prizes';
import { assertAllowedOrigin, jsonWithCors, preflight } from '@/features/members/cors';
import { ORDER_REF_RE, computeServerOrderLines, couponCover, generateOrderRef, mergeRequestedItems, serializeMemberOrder } from '@/features/members/orders';
import { checkRateLimit } from '@/features/members/rate-limit';
import { clearSessionCookie, getAuthenticatedMember } from '@/features/members/session';
import { pgError } from '@/lib/action';

export const dynamic = 'force-dynamic';
export const OPTIONS = (req: Request) => preflight(req);

const o = t.memberOrdersInJaimini;
const oi = t.memberOrderItemsInJaimini;
const p = t.productsInJaimini;
const c = t.categoriesInJaimini;
const cp = t.couponsInJaimini;

/** The coupon can't be used on this order: undoes the whole order, so nothing is saved at a wrong total. */
class CouponRefused extends Error {}

const CreateOrderInput = z.object({
  orderRef: z.string().trim().regex(ORDER_REF_RE).optional(),
  items: z
    .array(
      z.object({
        sku: z.string().trim().min(1).max(40),
        qty: z.coerce.number().int().min(1).max(999),
        size: z.string().trim().max(40).optional(),
      })
    )
    .min(1, 'Your cart is empty.')
    .max(50, 'Maximum 50 products per order.'),
  fulfillment: z.enum(['whatsapp', 'delivery', 'pickup']).default('whatsapp'),
  address: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(500).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)).optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  coupon: z.string().max(60).transform(normalizeCode).optional(),
});

export async function GET(req: Request) {
  const { member, setCookie, clearCookie } = await getAuthenticatedMember(req);
  if (!member) {
    return jsonWithCors(req, { error: 'Please sign in to view your orders.' }, { status: 401, setCookie: clearCookie ? clearSessionCookie() : null });
  }

  const [orders, statsRows] = await Promise.all([
    db.select().from(o).where(eq(o.memberId, member.id)).orderBy(desc(o.createdAt)).limit(50),
    db
      .select({
        total: sql<number>`count(*)::int`,
        pending: sql<number>`count(*) filter (where ${o.status} = 'pending')::int`,
        approved: sql<number>`count(*) filter (where ${o.status} = 'approved')::int`,
        completed: sql<number>`count(*) filter (where ${o.status} = 'completed')::int`,
        cancelled: sql<number>`count(*) filter (where ${o.status} = 'cancelled')::int`,
        savings: sql<number>`coalesce(sum(${o.discountAmount}) filter (where ${o.status} in ('approved', 'completed')), 0)::float`,
      })
      .from(o)
      .where(eq(o.memberId, member.id)),
  ]);

  const items = orders.length
    ? await db
        .select()
        .from(oi)
        .where(
          inArray(
            oi.orderId,
            orders.map((row) => row.id)
          )
        )
    : [];

  const itemsByOrder = new Map<string, typeof items>();
  for (const item of items) {
    const list = itemsByOrder.get(item.orderId) ?? [];
    list.push(item);
    itemsByOrder.set(item.orderId, list);
  }

  const s = statsRows[0] ?? { total: 0, pending: 0, approved: 0, completed: 0, cancelled: 0, savings: 0 };
  return jsonWithCors(
    req,
    {
      orders: orders.map((row) => serializeMemberOrder(row, itemsByOrder.get(row.id) ?? [])),
      stats: {
        total: s.total,
        pending: s.pending,
        approved: s.approved,
        completed: s.completed,
        cancelled: s.cancelled,
        savings: Number(s.savings ?? 0),
      },
    },
    { status: 200, setCookie }
  );
}

export async function POST(req: Request) {
  const blocked = assertAllowedOrigin(req);
  if (blocked) return blocked;

  const { member, setCookie, clearCookie } = await getAuthenticatedMember(req);
  if (!member) {
    return jsonWithCors(req, { error: 'Please sign in to place a member order.' }, { status: 401, setCookie: clearCookie ? clearSessionCookie() : null });
  }

  const limit = await checkRateLimit(`member:order:${member.id}`, { windowMs: 15 * 60_000, max: 20 });
  if (!limit.ok) return jsonWithCors(req, { error: 'Too many order submissions. Please wait a few minutes.' }, { status: 429, setCookie });

  const raw = await req.json().catch(() => null);
  const parsed = CreateOrderInput.safeParse(raw);
  if (!parsed.success) return jsonWithCors(req, { error: parsed.error.issues[0]?.message ?? 'Invalid order details.' }, { status: 400, setCookie });

  const input = parsed.data;

  // Idempotency: return the existing pending order if this member resubmits the same orderRef.
  if (input.orderRef) {
    const [existing] = await db
      .select()
      .from(o)
      .where(and(eq(o.orderRef, input.orderRef), eq(o.memberId, member.id), eq(o.status, 'pending')));
    if (existing) {
      const existingItems = await db.select().from(oi).where(eq(oi.orderId, existing.id));
      return jsonWithCors(req, { order: serializeMemberOrder(existing, existingItems), reused: true }, { status: 200, setCookie });
    }
  }

  const mergedItems = mergeRequestedItems(input.items);
  const skus = mergedItems.map((i) => i.sku);

  const [dbProducts, activeCategories, rules] = await Promise.all([
    db
      .select({
        id: p.id,
        sku: p.sku,
        name: p.name,
        pack: p.pack,
        categoryId: p.categoryId,
        price: p.price,
        discountEligible: p.discountEligible,
        memberDiscountPct: p.memberDiscountPct,
        rxRequired: p.rxRequired,
        outOfStock: p.outOfStock,
        sizes: p.sizes,
      })
      .from(p)
      .innerJoin(c, eq(c.id, p.categoryId))
      .where(and(eq(p.published, true), isNull(p.archivedAt), eq(c.isActive, true), inArray(p.sku, skus))),
    db.select({ id: c.id, memberDiscountPct: c.memberDiscountPct }).from(c).where(eq(c.isActive, true)),
    getDiscountRules(),
  ]);

  const categoryPctMap = new Map(activeCategories.map((cat) => [cat.id, cat.memberDiscountPct]));
  const computed = computeServerOrderLines(mergedItems, dbProducts, categoryPctMap, rules);
  // 409 = out of stock: the website stops there instead of sending the order on WhatsApp.
  if (!computed.ok) return jsonWithCors(req, { error: computed.error }, { status: computed.outOfStock ? 409 : 400, setCookie });

  // Avoid collision if a submitted orderRef already belongs to someone else or a non-pending order.
  let orderRef = input.orderRef ?? generateOrderRef();
  if (input.orderRef) {
    const [taken] = await db.select({ id: o.id }).from(o).where(eq(o.orderRef, orderRef));
    if (taken) orderRef = generateOrderRef();
  }

  const customerName = input.name ?? member.name;
  const customerEmail = input.email ?? member.email;
  const customerPhone = input.phone ?? member.phone;
  const deliveryAddress =
    input.fulfillment === 'pickup'
      ? 'Store Pickup at Jaimini Pharmacy, Urban Health Centre Chowk, Birauta, Pokhara-17'
      : (input.address ?? member.address ?? '').trim() || null;

  const save = db.transaction(async (tx) => {
    // The coupon's rules are read here, locked, never taken from the browser. The customer is locked
    // first, in the same order as the database's own check (0019_coupons.sql).
    let coupon: typeof cp.$inferSelect | null = null;
    let couponDiscount = 0;
    let couponRest = false;
    if (input.coupon) {
      await tx.execute(sql`select 1 from jaimini.members where id = ${member.id} for no key update`);
      [coupon = null] = await tx.select().from(cp).where(eq(cp.code, input.coupon)).for('no key update');
      if (!coupon) throw new CouponRefused(COUPON_PROBLEM.off);
      const [{ problem }] = await tx.execute<{ problem: string | null }>(
        sql`select jaimini.coupon_problem(${coupon.id}, ${member.id}, ${customerPhone}, null) as problem`
      );
      if (problem) throw new CouponRefused(COUPON_PROBLEM[problem] ?? COUPON_PROBLEM.off);
      const applied = couponForOrder(coupon, { total: computed.data.total, ...couponCover(computed.data.lines, dbProducts) });
      if (!applied.ok) throw new CouponRefused(applied.error);
      couponDiscount = applied.discount;
      couponRest = applied.rest;
    }

    // The member's waiting Lucky Draw reward, locked so two orders at once can't both use it
    // (the second waits, then finds it used). Its value comes from the database, never the browser.
    // Not together with a coupon: the reward then waits for another order.
    const [waiting] = coupon ? [] : await tx.execute<{ id: string; prize: string; amount: string }>(sql`
      select id, prize, amount from jaimini.member_spins
      where member_id = ${member.id} and prize <> 'try_again' and used_at is null and expires_at > now()
      order by spun_at desc limit 1
      for update`);
    const reward = waiting
      ? rewardForOrder(
          { prize: waiting.prize, amount: Number(waiting.amount) },
          { total: computed.data.total, hasUnpricedItems: computed.data.hasUnpricedItems, fulfillment: input.fulfillment }
        )
      : ({ apply: false } as const);
    const rewardDiscount = reward.apply ? reward.discount : 0;

    const [order] = await tx
      .insert(o)
      .values({
        orderRef,
        memberId: member.id,
        status: 'pending',
        customerName,
        customerEmail,
        customerPhone,
        fulfillment: input.fulfillment,
        deliveryAddress,
        notes: input.notes?.trim() || null,
        subtotal: String(computed.data.subtotal),
        discountAmount: String(computed.data.discountAmount),
        total: String(Math.round((computed.data.total - couponDiscount - rewardDiscount) * 100) / 100),
        hasUnpricedItems: computed.data.hasUnpricedItems,
        hasRxItems: computed.data.hasRxItems,
        ...(reward.apply ? { rewardPrize: reward.prize, rewardAmount: String(reward.amount), rewardDiscount: String(rewardDiscount) } : {}),
        ...(coupon
          ? { couponCode: coupon.code, couponKind: coupon.kind, couponValue: coupon.value, couponMaxDiscount: coupon.maxDiscount, couponDiscount: String(couponDiscount), couponRest }
          : {}),
      })
      .returning();

    // The database checks every rule again on this insert.
    if (coupon) await tx.execute(sql`insert into jaimini.coupon_uses (coupon_id, member_id, order_id) values (${coupon.id}, ${member.id}, ${order.id})`);

    // Only these two columns: the app's database role may not change anything else in a spin,
    // and the database refuses a used, expired or someone else's reward.
    if (reward.apply && waiting) {
      await tx.execute(sql`update jaimini.member_spins set used_at = now(), used_order_id = ${order.id} where id = ${waiting.id}`);
    }

    const insertedItems = await tx
      .insert(oi)
      .values(
        computed.data.lines.map((line) => ({
          orderId: order.id,
          productId: line.productId,
          sku: line.sku,
          name: line.name,
          pack: line.pack,
          size: line.size,
          qty: line.qty,
          unitPrice: line.unitPrice === null ? null : String(line.unitPrice),
          discountPct: String(line.discountPct),
          lineDiscount: String(line.lineDiscount),
          lineTotal: line.lineTotal === null ? null : String(line.lineTotal),
          rxRequired: line.rxRequired,
        }))
      )
      .returning();

    return { order, items: insertedItems };
  });

  let created: Awaited<typeof save>;
  try {
    created = await save;
  } catch (e) {
    const { code } = pgError(e);
    const error = e instanceof CouponRefused ? e.message : code === 'CP001' ? 'This coupon can no longer be used.' : null;
    if (!error) throw e;
    // 409 as for out of stock, so the website stops; couponProblem tells it to take the coupon off.
    return jsonWithCors(req, { error, couponProblem: true }, { status: 409, setCookie });
  }

  return jsonWithCors(req, { order: serializeMemberOrder(created.order, created.items), reused: false }, { status: 201, setCookie });
}
