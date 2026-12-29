import 'server-only';
import { desc, eq, gte, sql } from 'drizzle-orm';
import { db, t } from '@/db';
import { prizeLabel, wheelPrizes } from './prizes';

const sp = t.memberSpinsInJaimini;
export const SPIN_EVERY_MS = 24 * 60 * 60 * 1000;

export async function luckyDrawEnabled() {
  const [row] = await db.select({ on: t.settingsInJaimini.luckyDrawEnabled }).from(t.settingsInJaimini).where(eq(t.settingsInJaimini.id, true));
  return row?.on ?? false;
}

/** The owner's prize settings (chances and amounts), read fresh: a change counts from the next spin. */
export async function luckyDrawPrizes() {
  const [row] = await db.select({ p: t.settingsInJaimini.luckyDrawPrizes }).from(t.settingsInJaimini).where(eq(t.settingsInJaimini.id, true));
  return row.p;
}

type SpinRow = typeof sp.$inferSelect;

export function spinState(s: Pick<SpinRow, 'prize' | 'expiresAt' | 'usedAt'>, now: Date) {
  if (s.prize === 'try_again') return 'try_again' as const;
  if (s.usedAt) return 'used' as const;
  return s.expiresAt && s.expiresAt > now ? ('waiting' as const) : ('expired' as const);
}

export const serializeSpin = (s: SpinRow, now: Date) => ({
  prize: s.prize,
  label: prizeLabel(s.prize, s.amount),
  amount: Number(s.amount),
  spunAt: s.spunAt.toISOString(),
  expiresAt: s.expiresAt?.toISOString() ?? null,
  usedAt: s.usedAt?.toISOString() ?? null,
  state: spinState(s, now),
});

/** Everything the member's Lucky Draw page shows. Times come from the database clock. */
export async function memberLuckyDrawStatus(memberId: string) {
  const [[{ now }], enabled, prizes, spins] = await Promise.all([
    db.execute<{ now: Date }>(sql`select now() as now`),
    luckyDrawEnabled(),
    luckyDrawPrizes(),
    db.select().from(sp).where(eq(sp.memberId, memberId)).orderBy(desc(sp.spunAt)).limit(10),
  ]);
  const at = new Date(now);
  const last = spins[0];
  const nextSpinAt = last ? new Date(last.spunAt.getTime() + SPIN_EVERY_MS) : null;
  const waiting = spins.find((s) => spinState(s, at) === 'waiting');
  return {
    enabled,
    now: at.toISOString(),
    canSpin: enabled && (!nextSpinAt || nextSpinAt <= at),
    nextSpinAt: nextSpinAt && nextSpinAt > at ? nextSpinAt.toISOString() : null,
    reward: waiting ? serializeSpin(waiting, at) : null,
    history: spins.map((s) => serializeSpin(s, at)),
    prizes: wheelPrizes(prizes),
  };
}

const staffSpin = (s: SpinRow, orderRef: string | null, now: Date) => ({
  id: s.id,
  label: prizeLabel(s.prize, s.amount),
  state: spinState(s, now),
  spunAt: s.spunAt.toISOString(),
  expiresAt: s.expiresAt?.toISOString() ?? null,
  usedAt: s.usedAt?.toISOString() ?? null,
  orderRef,
});

/** The member's spins for the dashboard, newest first, with the order each reward was used on. */
export async function memberSpinsForStaff(memberId: string) {
  const rows = await db
    .select({ spin: sp, orderRef: t.memberOrdersInJaimini.orderRef })
    .from(sp)
    .leftJoin(t.memberOrdersInJaimini, eq(t.memberOrdersInJaimini.id, sp.usedOrderId))
    .where(eq(sp.memberId, memberId))
    .orderBy(desc(sp.spunAt))
    .limit(100);
  const now = new Date();
  return rows.map((r) => staffSpin(r.spin, r.orderRef, now));
}

/** Owner page counts: today (Nepal time) and the last 30 days. */
export async function luckyDrawStats() {
  const [row] = await db.execute<{ today: number; today_won: number; today_used: number; month: number; month_used: number; month_given: string }>(sql`
    select
      count(*) filter (where spun_at >= date_trunc('day', now() at time zone 'Asia/Kathmandu') at time zone 'Asia/Kathmandu')::int as today,
      count(*) filter (where prize <> 'try_again' and spun_at >= date_trunc('day', now() at time zone 'Asia/Kathmandu') at time zone 'Asia/Kathmandu')::int as today_won,
      count(*) filter (where used_at >= date_trunc('day', now() at time zone 'Asia/Kathmandu') at time zone 'Asia/Kathmandu')::int as today_used,
      count(*)::int as month,
      count(*) filter (where used_at is not null)::int as month_used,
      coalesce((select sum(o.reward_discount) from jaimini.member_orders o where o.created_at >= now() - interval '30 days'), 0)::text as month_given
    from jaimini.member_spins
    where spun_at >= now() - interval '30 days'
  `);
  const rows = await db
    .select({ spin: sp, memberName: t.membersInJaimini.name, orderRef: t.memberOrdersInJaimini.orderRef })
    .from(sp)
    .innerJoin(t.membersInJaimini, eq(t.membersInJaimini.id, sp.memberId))
    .leftJoin(t.memberOrdersInJaimini, eq(t.memberOrdersInJaimini.id, sp.usedOrderId))
    .where(gte(sp.spunAt, sql`now() - interval '30 days'`))
    .orderBy(desc(sp.spunAt))
    .limit(30);
  const now = new Date();
  return {
    counts: {
      today: Number(row?.today ?? 0),
      todayWon: Number(row?.today_won ?? 0),
      todayUsed: Number(row?.today_used ?? 0),
      month: Number(row?.month ?? 0),
      monthUsed: Number(row?.month_used ?? 0),
      monthGiven: Number(row?.month_given ?? 0),
    },
    recent: rows.map((r) => ({ ...staffSpin(r.spin, r.orderRef, now), member: { id: r.spin.memberId, name: r.memberName } })),
  };
}
