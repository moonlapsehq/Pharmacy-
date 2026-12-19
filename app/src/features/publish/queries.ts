import 'server-only';
import { and, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { db, t } from '@/db';
import { env } from '@/lib/env';

const a = t.auditLogInJaimini;
export const PUBLISH_ACTION = 'site.publish';
const PUBLISH = PUBLISH_ACTION;

/** When the website was last rebuilt from the dashboard, and catalog changes made since. */
export async function publishStatus() {
  const [last] = await db.select({ at: a.at }).from(a).where(eq(a.action, PUBLISH)).orderBy(desc(a.id)).limit(1);
  const since = last?.at ?? new Date(0);
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(a)
    .where(and(gt(a.at, since), inArray(a.tableName, ['products', 'categories', 'subcategories', 'product_images', 'blog_posts'])));
  return { connected: !!env.VERCEL_DEPLOY_HOOK_URL, lastAt: last?.at ?? null, pending: n };
}

export async function lastPublishWithin(seconds: number) {
  const [row] = await db
    .select({ id: a.id })
    .from(a)
    .where(sql`${a.action} = ${PUBLISH} and ${a.at} > now() - make_interval(secs => ${seconds})`)
    .limit(1);
  return !!row;
}

export type PublishStatus = Awaited<ReturnType<typeof publishStatus>>;
