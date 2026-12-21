import { eq } from 'drizzle-orm';
import { db, t } from '@/db';
import { assertAllowedOrigin, jsonWithCors, preflight } from '@/features/members/cors';
import { hashToken } from '@/features/members/crypto';
import { clearSessionCookie, readCookieToken } from '@/features/members/session';

export const dynamic = 'force-dynamic';
export const OPTIONS = (req: Request) => preflight(req);

export async function POST(req: Request) {
  const blocked = assertAllowedOrigin(req);
  if (blocked) return blocked;

  const token = readCookieToken(req);
  if (token) {
    await db.delete(t.memberSessionsInJaimini).where(eq(t.memberSessionsInJaimini.tokenHash, hashToken(token)));
  }
  return jsonWithCors(req, { ok: true }, { status: 200, setCookie: clearSessionCookie() });
}
