import 'server-only';
import { and, asc, count, desc, eq, gte, inArray, lt, not, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db, t } from '@/db';
import { nepalToUtc } from '@/lib/format';
import { signedDownloadUrls } from '@/lib/storage';
import { memberSpinsForStaff } from '@/features/lucky-draw/queries';
import { serializeMemberOrder } from './orders';
import type { RxStatus } from './prescriptions';
import type { MemberListQuery } from './schema';

const m = t.membersInJaimini;
const o = t.memberOrdersInJaimini;
const oi = t.memberOrderItemsInJaimini;
const u = t.usersInJaimini;
const rx = t.memberPrescriptionsInJaimini;
const rf = t.memberPrescriptionFilesInJaimini;

// Outer-row references inside correlated subqueries must name the table in full so Postgres
// doesn't resolve a bare "id" to the subquery table's own id column.
const MEMBER_ID = sql.raw('"jaimini"."members"."id"');

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (ch) => `\\${ch}`);

// Matches the members_search_trgm index expression (migration 0010).
const SEARCH_TEXT = sql`(${m.name} || ' ' || ${m.email} || ' ' || ${m.phone} || ' ' || ${m.phoneNormalized} || ' ' || coalesce(${m.address}, ''))`;
const HAS_ACTIVE_SESSION = sql`exists (select 1 from jaimini.member_sessions s where s.member_id = ${MEMBER_ID} and s.expires_at > now())`;
const HAS_PENDING_ORDER = sql`exists (select 1 from jaimini.member_orders mo where mo.member_id = ${MEMBER_ID} and mo.status = 'pending')`;
const HAS_ANY_ORDER = sql`exists (select 1 from jaimini.member_orders mo where mo.member_id = ${MEMBER_ID})`;

const ORDER: Record<MemberListQuery['sort'], SQL[]> = {
  newest: [desc(m.createdAt)],
  oldest: [asc(m.createdAt)],
  active: [sql`${m.lastSeenAt} desc nulls last`],
  name: [asc(sql`lower(${m.name})`)],
  'name-desc': [desc(sql`lower(${m.name})`)],
};

function nextDayNepal(day: string): Date {
  const start = nepalToUtc(`${day}T00:00`);
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}

export async function listMembers(f: MemberListQuery) {
  const where: SQL[] = [];
  if (f.q) where.push(sql`${SEARCH_TEXT} ilike ${`%${escapeLike(f.q)}%`}`);
  if (f.status === 'active') where.push(eq(m.active, true));
  if (f.status === 'deactivated') where.push(eq(m.active, false));
  if (f.session === 'signed-in') where.push(HAS_ACTIVE_SESSION);
  if (f.session === 'expired') where.push(not(HAS_ACTIVE_SESSION));
  if (f.orders === 'pending') where.push(HAS_PENDING_ORDER);
  if (f.orders === 'has-orders') where.push(HAS_ANY_ORDER);
  if (f.from) {
    const start = nepalToUtc(`${f.from}T00:00`);
    if (!Number.isNaN(start.getTime())) where.push(gte(m.createdAt, start));
  }
  if (f.to) {
    const end = nextDayNepal(f.to);
    if (!Number.isNaN(end.getTime())) where.push(lt(m.createdAt, end));
  }

  const predicate = where.length ? and(...where) : undefined;
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: m.id,
        name: m.name,
        email: m.email,
        phone: m.phone,
        phoneNormalized: m.phoneNormalized,
        address: m.address,
        active: m.active,
        createdAt: m.createdAt,
        lastLoginAt: m.lastLoginAt,
        lastSeenAt: m.lastSeenAt,
        sessionExpiresAt: sql<Date | null>`(select max(s.expires_at) from jaimini.member_sessions s where s.member_id = ${MEMBER_ID} and s.expires_at > now())`.mapWith((v) =>
          v ? new Date(v) : null
        ),
        activeSessions: sql<number>`(select count(*)::int from jaimini.member_sessions s where s.member_id = ${MEMBER_ID} and s.expires_at > now())`,
        orderCount: sql<number>`(select count(*)::int from jaimini.member_orders mo where mo.member_id = ${MEMBER_ID})`,
        pendingOrders: sql<number>`(select count(*)::int from jaimini.member_orders mo where mo.member_id = ${MEMBER_ID} and mo.status = 'pending')`,
      })
      .from(m)
      .where(predicate)
      .orderBy(...ORDER[f.sort], asc(m.id))
      .limit(f.size)
      .offset((f.page - 1) * f.size),
    db.select({ total: count() }).from(m).where(predicate),
  ]);

  return { rows, total, pages: Math.max(1, Math.ceil(total / f.size)) };
}

export async function memberStats() {
  const [[membersRow], [ordersRow]] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${m.active})::int`,
        signedIn: sql<number>`count(*) filter (where ${HAS_ACTIVE_SESSION})::int`,
        joined30d: sql<number>`count(*) filter (where ${m.createdAt} >= now() - interval '30 days')::int`,
      })
      .from(m),
    db
      .select({
        pendingOrders: sql<number>`count(*) filter (where ${o.status} = 'pending')::int`,
      })
      .from(o),
  ]);
  return { ...membersRow, pendingOrders: ordersRow.pendingOrders };
}

/** Loads one member profile with safe fields, 30-day session info, and up to 100 recent orders. */
export async function getMemberProfile(rawId: string) {
  const parsed = z.uuid().safeParse(rawId);
  if (!parsed.success) return null;

  const [member] = await db
    .select({
      id: m.id,
      name: m.name,
      email: m.email,
      phone: m.phone,
      phoneNormalized: m.phoneNormalized,
      address: m.address,
      active: m.active,
      createdAt: m.createdAt,
      lastLoginAt: m.lastLoginAt,
      lastSeenAt: m.lastSeenAt,
      sessionExpiresAt: sql<Date | null>`(select max(s.expires_at) from jaimini.member_sessions s where s.member_id = ${MEMBER_ID} and s.expires_at > now())`.mapWith((v) =>
        v ? new Date(v) : null
      ),
      activeSessions: sql<number>`(select count(*)::int from jaimini.member_sessions s where s.member_id = ${MEMBER_ID} and s.expires_at > now())`,
    })
    .from(m)
    .where(eq(m.id, parsed.data));

  if (!member) return null;

  const orders = await db
    .select({
      id: o.id,
      orderRef: o.orderRef,
      status: o.status,
      customerName: o.customerName,
      customerEmail: o.customerEmail,
      customerPhone: o.customerPhone,
      fulfillment: o.fulfillment,
      deliveryAddress: o.deliveryAddress,
      notes: o.notes,
      subtotal: o.subtotal,
      discountAmount: o.discountAmount,
      total: o.total,
      hasUnpricedItems: o.hasUnpricedItems,
      hasRxItems: o.hasRxItems,
      staffNote: o.staffNote,
      rewardPrize: o.rewardPrize,
      rewardAmount: o.rewardAmount,
      rewardDiscount: o.rewardDiscount,
      couponCode: o.couponCode,
      couponKind: o.couponKind,
      couponValue: o.couponValue,
      couponMaxDiscount: o.couponMaxDiscount,
      couponDiscount: o.couponDiscount,
      couponRest: o.couponRest,
      reviewedAt: o.reviewedAt,
      reviewedByName: u.name,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
    })
    .from(o)
    .leftJoin(u, eq(u.id, o.reviewedBy))
    .where(eq(o.memberId, member.id))
    .orderBy(desc(o.createdAt))
    .limit(100);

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

  const [prescriptions, spins] = await Promise.all([memberPrescriptions(member.id), memberSpinsForStaff(member.id)]);

  return {
    member: {
      ...member,
      createdAt: member.createdAt.toISOString(),
      lastLoginAt: member.lastLoginAt?.toISOString() ?? null,
      lastSeenAt: member.lastSeenAt?.toISOString() ?? null,
      sessionExpiresAt: member.sessionExpiresAt?.toISOString() ?? null,
    },
    orders: orders.map((row) => ({
      ...serializeMemberOrder(row, itemsByOrder.get(row.id) ?? []),
      reviewedByName: row.reviewedByName ?? null,
    })),
    prescriptions,
    spins,
  };
}

/** A member's prescriptions with links that open each private file for 30 minutes. */
async function memberPrescriptions(memberId: string) {
  const rows = await db
    .select({
      id: rx.id,
      rxRef: rx.rxRef,
      status: rx.status,
      patientName: rx.patientName,
      phone: rx.phone,
      orderRef: rx.orderRef,
      notes: rx.notes,
      staffNote: rx.staffNote,
      reviewedAt: rx.reviewedAt,
      reviewedByName: u.name,
      createdAt: rx.createdAt,
    })
    .from(rx)
    .leftJoin(u, eq(u.id, rx.reviewedBy))
    .where(eq(rx.memberId, memberId))
    .orderBy(desc(rx.createdAt))
    .limit(100);
  if (!rows.length) return [];

  const files = await db.select().from(rf).where(inArray(rf.prescriptionId, rows.map((r) => r.id))).orderBy(asc(rf.position));
  // If storage can't sign right now, the page still loads and says the files can't be opened.
  const urls = await signedDownloadUrls('jaimini-rx', files.map((f) => f.path), 1800).catch(() => new Map<string, string>());

  return rows.map((r) => ({
    ...r,
    status: r.status as RxStatus,
    reviewedByName: r.reviewedByName ?? null,
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    files: files
      .filter((f) => f.prescriptionId === r.id)
      .map((f) => ({ id: f.id, kind: f.kind as 'image' | 'pdf', name: f.originalName, bytes: f.bytes, width: f.width, height: f.height, url: urls.get(f.path) ?? null })),
  }));
}

export type MemberRow = Awaited<ReturnType<typeof listMembers>>['rows'][number];
export type MemberProfileData = NonNullable<Awaited<ReturnType<typeof getMemberProfile>>>;
