import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { env } from '@/lib/env';
import { bearerOk } from '@/lib/bearer';
import { lastPublishWithin, PUBLISH_ACTION } from '@/features/publish/queries';

// POST /api/publish/scheduled: called hourly by a scheduler (Bearer CRON_TOKEN). If a scheduled blog
// post's time has come since the website was last rebuilt, rebuilds it now. Otherwise does nothing.
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!env.CRON_TOKEN) return Response.json({ error: 'scheduler is not configured' }, { status: 503 });
  if (!bearerOk(req, env.CRON_TOKEN)) return Response.json({ error: 'unauthorized' }, { status: 401, headers: { 'www-authenticate': 'Bearer' } });

  const [{ due }] = (await db.execute(sql`
    select count(*)::int as due from jaimini.blog_posts
    where status = 'published' and publish_at <= now()
      and publish_at > coalesce((select max(at) from jaimini.audit_log where action = ${PUBLISH_ACTION}), 'epoch')`)) as unknown as [{ due: number }];
  if (!due) return Response.json({ published: false });

  if (!env.VERCEL_DEPLOY_HOOK_URL) return Response.json({ error: 'Publishing is not connected yet' }, { status: 503 });
  if (await lastPublishWithin(60)) return Response.json({ published: false, reason: 'already updating' });
  const res = await fetch(env.VERCEL_DEPLOY_HOOK_URL, { method: 'POST', cache: 'no-store' }).catch(() => null);
  if (!res?.ok) return Response.json({ error: 'could not reach the website host' }, { status: 502 });
  await db.execute(sql`select jaimini.log_event(${PUBLISH_ACTION}, null, null, ${JSON.stringify({ reason: 'scheduled', posts: due })}::jsonb)`);
  return Response.json({ published: true, posts: due });
}
