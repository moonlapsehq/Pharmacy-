import 'server-only';
import { desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { db, t } from '@/db';

const a = t.auditLogInJaimini;

/** The activity log's filter tabs and the audit rows each one covers. */
export const ACTIVITY_AREAS = {
  all: { label: 'Everything', where: undefined },
  products: { label: 'Products', where: inArray(a.tableName, ['products', 'product_images']) },
  categories: { label: 'Categories', where: inArray(a.tableName, ['categories', 'subcategories']) },
  staff: { label: 'Staff', where: inArray(a.tableName, ['users', 'staff_invites']) },
  blog: { label: 'Blog', where: eq(a.tableName, 'blog_posts') },
  banner: { label: 'Home banner', where: eq(a.tableName, 'banner_slides') },
  website: { label: 'Publishing', where: eq(a.action, 'site.publish') },
} satisfies Record<string, { label: string; where: SQL | undefined }>;
export type ActivityArea = keyof typeof ACTIVITY_AREAS;

/** Newest first. Fetch one more than you show to know whether there is an older page. */
export async function recentActivity({ limit, offset = 0, area = 'all' }: { limit: number; offset?: number; area?: ActivityArea }) {
  return db
    .select({
      id: a.id,
      at: a.at,
      actorName: sql<string | null>`(select name from jaimini.users x where x.id::text = ${a.actorId})`,
      actorRole: a.actorRole,
      action: a.action,
      tableName: a.tableName,
      before: a.before,
      after: a.after,
      subjectName: sql<string | null>`(select name from jaimini.users x where x.id::text = coalesce(${a.after}->>'user_id', ${a.before}->>'user_id', case when ${a.tableName} = 'users' then ${a.rowId} end))`,
    })
    .from(a)
    .where(ACTIVITY_AREAS[area].where)
    .orderBy(desc(a.id))
    .limit(limit)
    .offset(offset);
}
export type ActivityRow = Awaited<ReturnType<typeof recentActivity>>[number];

export const actorLabel = (r: Pick<ActivityRow, 'actorName' | 'actorRole'>) => r.actorName ?? (r.actorRole === 'cli' ? 'Setup script' : 'System');
