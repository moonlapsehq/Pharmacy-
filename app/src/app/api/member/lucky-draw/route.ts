import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { memberLuckyDrawStatus, serializeSpin } from '@/features/lucky-draw/queries';
import { assertAllowedOrigin, jsonWithCors, preflight } from '@/features/members/cors';
import { checkRateLimit, requestIp } from '@/features/members/rate-limit';
import { clearSessionCookie, getAuthenticatedMember } from '@/features/members/session';

export const dynamic = 'force-dynamic';
export const OPTIONS = (req: Request) => preflight(req);

/** The member's Lucky Draw: can they spin, when next, any reward waiting, last 10 spins. */
export async function GET(req: Request) {
  const { member, setCookie, clearCookie } = await getAuthenticatedMember(req);
  if (!member) {
    return jsonWithCors(req, { error: 'Please sign in to play the Lucky Draw.' }, { status: 401, setCookie: clearCookie ? clearSessionCookie() : null });
  }
  return jsonWithCors(req, await memberLuckyDrawStatus(member.id), { status: 200, setCookie });
}

const REFUSED: Record<string, [number, string]> = {
  LD001: [403, 'The Lucky Draw is paused right now. Please check back later.'],
  LD002: [429, 'You have already spun in the last 24 hours.'],
  LD003: [401, 'Please sign in again.'],
};

/**
 * One spin. The request carries nothing but the session: the database draws the prize, checks
 * the 24-hour rule under a lock on the member, and sets every time (0016_lucky_draw.sql).
 */
export async function POST(req: Request) {
  const blocked = assertAllowedOrigin(req);
  if (blocked) return blocked;

  const { member, setCookie, clearCookie } = await getAuthenticatedMember(req);
  if (!member) {
    return jsonWithCors(req, { error: 'Please sign in to play the Lucky Draw.' }, { status: 401, setCookie: clearCookie ? clearSessionCookie() : null });
  }

  const [byMember, byIp] = await Promise.all([
    checkRateLimit(`member:spin:${member.id}`, { windowMs: 10 * 60_000, max: 10 }),
    checkRateLimit(`ip:spin:${requestIp(req)}`, { windowMs: 10 * 60_000, max: 30 }),
  ]);
  if (!byMember.ok || !byIp.ok) return jsonWithCors(req, { error: 'Too many tries. Please wait a few minutes.' }, { status: 429, setCookie });

  try {
    // Only member_id: the app's database role may not write anything else into a spin.
    const [row] = await db.execute<{ id: string; member_id: string; prize: string; amount: string; spun_at: Date; expires_at: Date | null; used_at: Date | null; used_order_id: string | null }>(
      sql`insert into jaimini.member_spins (member_id) values (${member.id}) returning *`
    );
    const status = await memberLuckyDrawStatus(member.id);
    const spin = serializeSpin(
      {
        id: row.id,
        memberId: row.member_id,
        prize: row.prize,
        amount: row.amount,
        spunAt: new Date(row.spun_at),
        expiresAt: row.expires_at ? new Date(row.expires_at) : null,
        usedAt: null,
        usedOrderId: null,
      },
      new Date(status.now)
    );
    return jsonWithCors(req, { spin, status }, { status: 201, setCookie });
  } catch (e) {
    const err = e as { code?: string; cause?: { code?: string } };
    const refused = REFUSED[err.code ?? err.cause?.code ?? ''];
    if (!refused) throw e;
    const status = await memberLuckyDrawStatus(member.id);
    return jsonWithCors(req, { error: refused[1], status }, { status: refused[0], setCookie });
  }
}
