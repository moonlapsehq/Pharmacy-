import { z } from 'zod';
import { normalizeCode } from '@/features/coupons/coupons';
import { checkCoupon, memberCoupons } from '@/features/coupons/queries';
import { assertAllowedOrigin, jsonWithCors, preflight } from '@/features/members/cors';
import { checkRateLimit, requestIp } from '@/features/members/rate-limit';
import { clearSessionCookie, getAuthenticatedMember } from '@/features/members/session';

export const dynamic = 'force-dynamic';
export const OPTIONS = (req: Request) => preflight(req);

const SIGN_IN = 'Please sign in to use a coupon.';

/** The coupons shown to everyone that this member can still use. Private codes are never listed. */
export async function GET(req: Request) {
  const { member, setCookie, clearCookie } = await getAuthenticatedMember(req);
  if (!member) return jsonWithCors(req, { error: SIGN_IN }, { status: 401, setCookie: clearCookie ? clearSessionCookie() : null });
  return jsonWithCors(req, { coupons: await memberCoupons(member.id) }, { status: 200, setCookie });
}

/** Checks a typed code. Nothing is used up here: that happens when the order is saved. */
export async function POST(req: Request) {
  const blocked = assertAllowedOrigin(req);
  if (blocked) return blocked;
  const { member, setCookie, clearCookie } = await getAuthenticatedMember(req);
  if (!member) return jsonWithCors(req, { error: SIGN_IN }, { status: 401, setCookie: clearCookie ? clearSessionCookie() : null });

  // Private codes must not be found by guessing.
  const [byMember, byIp] = await Promise.all([
    checkRateLimit(`member:coupon:${member.id}`, { windowMs: 10 * 60_000, max: 15 }),
    checkRateLimit(`ip:coupon:${requestIp(req)}`, { windowMs: 10 * 60_000, max: 45 }),
  ]);
  if (!byMember.ok || !byIp.ok) return jsonWithCors(req, { error: 'Too many tries. Please wait a few minutes.' }, { status: 429, setCookie });

  const parsed = z.object({ code: z.string().max(60) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonWithCors(req, { error: 'Enter a coupon code.' }, { status: 400, setCookie });
  const res = await checkCoupon(normalizeCode(parsed.data.code), member.id);
  return res.ok ? jsonWithCors(req, { coupon: res.coupon }, { status: 200, setCookie }) : jsonWithCors(req, { error: res.error }, { status: 400, setCookie });
}
