import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';

/** Reads client IP from proxy headers (`x-real-ip` overwritten by nginx/Vercel, fallback `x-forwarded-for`). */
export function requestIp(req: Request): string {
  const real = req.headers.get('x-real-ip')?.split(',')[0]?.trim();
  if (real) return real.slice(0, 64);
  const fwd = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (fwd) return fwd.slice(0, 64);
  return 'unknown';
}

/** Fixed-window Postgres-backed rate limiter reusing `jaimini.rate_limits`. */
export async function checkRateLimit(key: string, { windowMs, max }: { windowMs: number; max: number }): Promise<{ ok: boolean; retryAfterSec?: number }> {
  const nowMs = Date.now();
  const rows = await db.execute<{ count: number; last_request: string | number }>(sql`
    insert into jaimini.rate_limits (key, count, last_request)
    values (${key.slice(0, 200)}, 1, ${nowMs})
    on conflict (key) do update set
      count = case when jaimini.rate_limits.last_request + ${windowMs} < ${nowMs} then 1 else jaimini.rate_limits.count + 1 end,
      last_request = case when jaimini.rate_limits.last_request + ${windowMs} < ${nowMs} then ${nowMs} else jaimini.rate_limits.last_request end
    returning count, last_request
  `);
  const row = rows[0];
  if (!row) return { ok: true };
  if (Number(row.count) > max) {
    const resetAt = Number(row.last_request) + windowMs;
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((resetAt - nowMs) / 1000)) };
  }
  return { ok: true };
}
