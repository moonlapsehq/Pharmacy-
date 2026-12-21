import { and, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, t } from '@/db';
import { isBreachedPassword } from '@/features/auth/passwords';
import { assertAllowedOrigin, jsonWithCors, preflight } from '@/features/members/cors';
import { MEMBER_MAX_PASSWORD, MEMBER_MIN_PASSWORD, hashMemberPassword, hashToken } from '@/features/members/crypto';
import { checkRateLimit, requestIp } from '@/features/members/rate-limit';
import { createMemberSession, serializeMember } from '@/features/members/session';

export const dynamic = 'force-dynamic';
export const OPTIONS = (req: Request) => preflight(req);

const m = t.membersInJaimini;
const r = t.memberPasswordResetsInJaimini;
const s = t.memberSessionsInJaimini;

const ResetInput = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'This reset link is invalid or has expired. Ask Jaimini Pharmacy for a new one.'),
  newPassword: z
    .string()
    .min(MEMBER_MIN_PASSWORD, `Use at least ${MEMBER_MIN_PASSWORD} characters for your new password.`)
    .max(MEMBER_MAX_PASSWORD, 'Password is too long.'),
});

export async function POST(req: Request) {
  const blocked = assertAllowedOrigin(req);
  if (blocked) return blocked;

  const ip = requestIp(req);
  const limit = await checkRateLimit(`member:reset:${ip}`, { windowMs: 15 * 60_000, max: 5 });
  if (!limit.ok) return jsonWithCors(req, { error: 'Too many attempts. Wait a few minutes and try again.' }, { status: 429 });

  const raw = await req.json().catch(() => null);
  const parsed = ResetInput.safeParse(raw);
  if (!parsed.success) return jsonWithCors(req, { error: parsed.error.issues[0]?.message ?? 'Invalid reset link.' }, { status: 400 });

  if (await isBreachedPassword(parsed.data.newPassword)) {
    return jsonWithCors(req, { error: 'This password has appeared in a data breach. Please choose a different password.' }, { status: 400 });
  }

  const now = new Date();
  const [found] = await db
    .select({
      resetId: r.id,
      memberId: m.id,
      name: m.name,
      email: m.email,
      phone: m.phone,
      address: m.address,
      active: m.active,
      createdAt: m.createdAt,
    })
    .from(r)
    .innerJoin(m, eq(m.id, r.memberId))
    .where(and(eq(r.tokenHash, hashToken(parsed.data.token)), isNull(r.usedAt), gt(r.expiresAt, now)));

  if (!found || !found.active) {
    return jsonWithCors(req, { error: 'This reset link is invalid or has expired. Ask Jaimini Pharmacy for a new one.' }, { status: 400 });
  }

  const passwordHash = await hashMemberPassword(parsed.data.newPassword);
  const consumed = await db.transaction(async (tx) => {
    const [marked] = await tx
      .update(r)
      .set({ usedAt: now })
      .where(and(eq(r.id, found.resetId), isNull(r.usedAt)))
      .returning({ id: r.id });
    if (!marked) return false;
    await tx.update(m).set({ passwordHash, lastLoginAt: now, lastSeenAt: now }).where(eq(m.id, found.memberId));
    await tx.delete(s).where(eq(s.memberId, found.memberId));
    return true;
  });

  if (!consumed) {
    return jsonWithCors(req, { error: 'This reset link has already been used. Ask Jaimini Pharmacy for a new one.' }, { status: 400 });
  }

  const { cookie, expiresAt } = await createMemberSession(found.memberId, req);
  return jsonWithCors(
    req,
    { member: serializeMember({ id: found.memberId, name: found.name, email: found.email, phone: found.phone, address: found.address, createdAt: found.createdAt }, expiresAt) },
    { status: 200, setCookie: cookie }
  );
}
