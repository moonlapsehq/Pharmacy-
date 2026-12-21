import { eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, t } from '@/db';
import { isBreachedPassword } from '@/features/auth/passwords';
import { assertAllowedOrigin, jsonWithCors, preflight } from '@/features/members/cors';
import { MEMBER_MAX_PASSWORD, MEMBER_MIN_PASSWORD, hashMemberPassword, normalizePhone } from '@/features/members/crypto';
import { checkRateLimit, requestIp } from '@/features/members/rate-limit';
import { createMemberSession, serializeMember } from '@/features/members/session';

export const dynamic = 'force-dynamic';
export const OPTIONS = (req: Request) => preflight(req);

const m = t.membersInJaimini;

const SignupInput = z.object({
  name: z.string().trim().min(1, 'Enter your full name.').max(120, 'Name is too long.'),
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.').max(254, 'Email is too long.')),
  phone: z.string().trim().min(7, 'Enter a valid mobile number.').max(20, 'Mobile number is too long.'),
  password: z
    .string()
    .min(MEMBER_MIN_PASSWORD, `Use at least ${MEMBER_MIN_PASSWORD} characters for your password.`)
    .max(MEMBER_MAX_PASSWORD, 'Password is too long.'),
});

function isUniqueViolation(err: unknown): string | null {
  const cause = (err as { cause?: { code?: string; constraint_name?: string; constraint?: string } } | null)?.cause ?? (err as { code?: string; constraint_name?: string; constraint?: string } | null);
  if (cause?.code !== '23505') return null;
  return cause.constraint_name ?? cause.constraint ?? 'unique';
}

export async function POST(req: Request) {
  const blocked = assertAllowedOrigin(req);
  if (blocked) return blocked;

  const ip = requestIp(req);
  const limit = await checkRateLimit(`member:signup:${ip}`, { windowMs: 15 * 60_000, max: 10 });
  if (!limit.ok) return jsonWithCors(req, { error: 'Too many signup attempts. Please wait a few minutes and try again.' }, { status: 429 });

  const raw = await req.json().catch(() => null);
  const parsed = SignupInput.safeParse(raw);
  if (!parsed.success) return jsonWithCors(req, { error: parsed.error.issues[0]?.message ?? 'Please check your details.' }, { status: 400 });

  const phoneNormalized = normalizePhone(parsed.data.phone);
  if (!phoneNormalized) return jsonWithCors(req, { error: 'Enter a valid mobile number (7–15 digits).' }, { status: 400 });

  if (await isBreachedPassword(parsed.data.password)) {
    return jsonWithCors(req, { error: 'This password has appeared in a data breach. Please choose a different password.' }, { status: 400 });
  }

  const existing = await db
    .select({ email: m.email, phoneNormalized: m.phoneNormalized })
    .from(m)
    .where(or(eq(m.email, parsed.data.email), eq(m.phoneNormalized, phoneNormalized)));
  if (existing.some((row) => row.email === parsed.data.email)) {
    return jsonWithCors(req, { error: 'An account with this email already exists. Try signing in.' }, { status: 409 });
  }
  if (existing.some((row) => row.phoneNormalized === phoneNormalized)) {
    return jsonWithCors(req, { error: 'An account with this mobile number already exists. Try signing in.' }, { status: 409 });
  }

  const now = new Date();
  const passwordHash = await hashMemberPassword(parsed.data.password);

  let created;
  try {
    [created] = await db
      .insert(m)
      .values({
        name: parsed.data.name,
        email: parsed.data.email,
        phone: parsed.data.phone,
        phoneNormalized,
        passwordHash,
        active: true,
        lastLoginAt: now,
        lastSeenAt: now,
      })
      .returning({
        id: m.id,
        name: m.name,
        email: m.email,
        phone: m.phone,
        address: m.address,
        createdAt: m.createdAt,
      });
  } catch (err) {
    const constraint = isUniqueViolation(err);
    if (constraint?.includes('phone')) return jsonWithCors(req, { error: 'An account with this mobile number already exists. Try signing in.' }, { status: 409 });
    if (constraint) return jsonWithCors(req, { error: 'An account with this email already exists. Try signing in.' }, { status: 409 });
    throw err;
  }

  const { cookie, expiresAt } = await createMemberSession(created.id, req);
  return jsonWithCors(req, { member: serializeMember(created, expiresAt) }, { status: 201, setCookie: cookie });
}
