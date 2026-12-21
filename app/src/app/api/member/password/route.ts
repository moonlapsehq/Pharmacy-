import { and, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { db, t } from '@/db';
import { isBreachedPassword } from '@/features/auth/passwords';
import { assertAllowedOrigin, jsonWithCors, preflight } from '@/features/members/cors';
import { MEMBER_MAX_PASSWORD, MEMBER_MIN_PASSWORD, hashMemberPassword, verifyMemberPassword } from '@/features/members/crypto';
import { checkRateLimit } from '@/features/members/rate-limit';
import { clearSessionCookie, getAuthenticatedMember } from '@/features/members/session';

export const dynamic = 'force-dynamic';
export const OPTIONS = (req: Request) => preflight(req);

const m = t.membersInJaimini;
const s = t.memberSessionsInJaimini;

const PasswordInput = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.').max(MEMBER_MAX_PASSWORD),
  newPassword: z
    .string()
    .min(MEMBER_MIN_PASSWORD, `Use at least ${MEMBER_MIN_PASSWORD} characters for your new password.`)
    .max(MEMBER_MAX_PASSWORD, 'Password is too long.'),
});

export async function POST(req: Request) {
  const blocked = assertAllowedOrigin(req);
  if (blocked) return blocked;

  const { member, sessionId, setCookie, clearCookie } = await getAuthenticatedMember(req);
  if (!member || !sessionId) {
    return jsonWithCors(req, { error: 'Please sign in again.' }, { status: 401, setCookie: clearCookie ? clearSessionCookie() : null });
  }

  const limit = await checkRateLimit(`member:pw:${member.id}`, { windowMs: 15 * 60_000, max: 5 });
  if (!limit.ok) return jsonWithCors(req, { error: 'Too many password change attempts. Wait a few minutes and try again.' }, { status: 429 });

  const raw = await req.json().catch(() => null);
  const parsed = PasswordInput.safeParse(raw);
  if (!parsed.success) return jsonWithCors(req, { error: parsed.error.issues[0]?.message ?? 'Check your password fields.' }, { status: 400 });

  const [row] = await db.select({ passwordHash: m.passwordHash }).from(m).where(eq(m.id, member.id));
  if (!row || !(await verifyMemberPassword(parsed.data.currentPassword, row.passwordHash))) {
    return jsonWithCors(req, { error: 'Your current password is wrong.' }, { status: 400 });
  }

  if (await isBreachedPassword(parsed.data.newPassword)) {
    return jsonWithCors(req, { error: 'This password has appeared in a data breach. Please choose a different password.' }, { status: 400 });
  }

  const nextHash = await hashMemberPassword(parsed.data.newPassword);
  await db.update(m).set({ passwordHash: nextHash }).where(eq(m.id, member.id));
  // Sign out all other devices/sessions, keep this one active.
  await db.delete(s).where(and(eq(s.memberId, member.id), ne(s.id, sessionId)));

  return jsonWithCors(req, { ok: true }, { status: 200, setCookie });
}
