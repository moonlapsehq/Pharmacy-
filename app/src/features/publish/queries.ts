import 'server-only';
import { and, desc, eq, gt, inArray, or, sql } from 'drizzle-orm';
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
    .where(
      and(
        gt(a.at, since),
        or(
          inArray(a.tableName, ['products', 'categories', 'subcategories', 'product_images', 'blog_posts', 'banner_slides']),
          // A private coupon is never on the website, so changing one leaves nothing to publish.
          and(eq(a.tableName, 'coupons'), or(sql`${a.before} ->> 'is_public' = 'true'`, sql`${a.after} ->> 'is_public' = 'true'`))
        )
      )
    );
  return { connected: !!env.WEBSITE_DEPLOY_HOOK_URL, lastAt: last?.at ?? null, pending: n };
}

/** Asks the website host to rebuild the site. Null when it couldn't be reached. */
export function triggerWebsiteBuild() {
  const headers: Record<string, string> = env.WEBSITE_DEPLOY_HOOK_TOKEN ? { authorization: `Bearer ${env.WEBSITE_DEPLOY_HOOK_TOKEN}` } : {};
  return fetch(env.WEBSITE_DEPLOY_HOOK_URL!, { method: 'POST', headers, cache: 'no-store' }).catch(() => null);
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
