import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, t } from '@/db';
import { assertAllowedOrigin, jsonWithCors, preflight } from '@/features/members/cors';
import { DUMMY_PASSWORD_HASH, normalizePhone, verifyMemberPassword } from '@/features/members/crypto';
import { checkRateLimit, requestIp } from '@/features/members/rate-limit';
import { createMemberSession, serializeMember } from '@/features/members/session';

export const dynamic = 'force-dynamic';
export const OPTIONS = (req: Request) => preflight(req);

const m = t.membersInJaimini;

const LoginInput = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or mobile number.').max(254),
  password: z.string().min(1, 'Enter your password.').max(128),
});

export async function POST(req: Request) {
  const blocked = assertAllowedOrigin(req);
  if (blocked) return blocked;

  const ip = requestIp(req);
  const ipLimit = await checkRateLimit(`member:login-ip:${ip}`, { windowMs: 5 * 60_000, max: 10 });
  if (!ipLimit.ok) return jsonWithCors(req, { error: 'Too many sign-in attempts. Wait a few minutes and try again.' }, { status: 429 });

  const raw = await req.json().catch(() => null);
  const parsed = LoginInput.safeParse(raw);
  if (!parsed.success) return jsonWithCors(req, { error: parsed.error.issues[0]?.message ?? 'Enter your email or mobile number and password.' }, { status: 400 });

  const rawId = parsed.data.identifier;
  const isEmail = rawId.includes('@');
  const key = isEmail ? rawId.toLowerCase() : (normalizePhone(rawId) ?? rawId.toLowerCase());

  const idLimit = await checkRateLimit(`member:login-id:${key}`, { windowMs: 5 * 60_000, max: 8 });
  if (!idLimit.ok) return jsonWithCors(req, { error: 'Too many sign-in attempts. Wait a few minutes and try again.' }, { status: 429 });

  let member = null;
  if (isEmail) {
    [member] = await db.select().from(m).where(eq(m.email, rawId.toLowerCase()));
  } else {
    const phoneNormalized = normalizePhone(rawId);
    if (phoneNormalized) [member] = await db.select().from(m).where(eq(m.phoneNormalized, phoneNormalized));
  }

  const ok = await verifyMemberPassword(parsed.data.password, member?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!member || !ok) {
    return jsonWithCors(req, { error: 'Wrong email/mobile number or password.' }, { status: 401 });
  }
  if (!member.active) {
    return jsonWithCors(req, { error: 'This account is deactivated. Please contact Jaimini Pharmacy.' }, { status: 403 });
  }

  const now = new Date();
  await db.update(m).set({ lastLoginAt: now, lastSeenAt: now }).where(eq(m.id, member.id));
  const { cookie, expiresAt } = await createMemberSession(member.id, req);
  return jsonWithCors(req, { member: serializeMember(member, expiresAt) }, { status: 200, setCookie: cookie });
}
