import 'server-only';
import { sql } from 'drizzle-orm';
import { cache } from 'react';
import { db, t } from '@/db';
import type { DiscountRules } from './rules';

const s = t.settingsInJaimini;

/** The standard member discount and the prescription rule (one settings row). */
export const getDiscountRules = cache(async (): Promise<DiscountRules & { standardPct: number; updatedAt: Date | null }> => {
  const [row] = await db.select().from(s).limit(1);
  return { standardPct: Number(row?.memberDiscountPct ?? 0), onRx: row?.memberDiscountOnRx ?? false, updatedAt: row?.updatedAt ?? null };
});

/** How many products have their own discount, or none, for the overview page. */
export async function productDiscountCounts() {
  const [r] = await db.execute<{ own: number; none: number }>(sql`
    select count(*) filter (where discount_eligible and member_discount_pct is not null)::int as own,
           count(*) filter (where not discount_eligible)::int as none
    from jaimini.products where archived_at is null`);
  return r;
}
