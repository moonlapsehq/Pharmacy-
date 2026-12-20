'use server';
import { sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { env } from '@/lib/env';
import { fail, type ActionResult } from '@/lib/action';
import { lastPublishWithin, PUBLISH_ACTION } from './queries';

/** Rebuilds the website from the catalog (Vercel deploy hook). At most once a minute. */
export async function publishSite(): Promise<ActionResult> {
  const me = await requireStaff('products.edit');
  if (!env.VERCEL_DEPLOY_HOOK_URL) return fail('Publishing is not connected yet. Ask Moonlapse to connect the website.');
  if (await lastPublishWithin(60)) return fail('The website is already updating. Try again in a minute.');
  const res = await fetch(env.VERCEL_DEPLOY_HOOK_URL, { method: 'POST', cache: 'no-store' }).catch(() => null);
  if (!res?.ok) return fail('Could not reach the website host. Try again in a few minutes.');
  await withActor(me, (tx) => tx.execute(sql`select jaimini.log_event(${PUBLISH_ACTION})`));
  revalidatePath('/', 'layout');
  return { ok: true };
}
