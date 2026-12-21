import { and, eq, ne, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, t } from '@/db';
import { assertAllowedOrigin, jsonWithCors, preflight } from '@/features/members/cors';
import { normalizePhone } from '@/features/members/crypto';
import { clearSessionCookie, getAuthenticatedMember, serializeMember } from '@/features/members/session';

export const dynamic = 'force-dynamic';
export const OPTIONS = (req: Request) => preflight(req);

const m = t.membersInJaimini;

const UpdateInput = z.object({
  name: z.string().trim().min(1, 'Enter your full name.').max(120, 'Name is too long.'),
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.').max(254, 'Email is too long.')),
  phone: z.string().trim().min(7, 'Enter a valid mobile number.').max(20, 'Mobile number is too long.'),
  address: z.string().trim().max(300, 'Address must be under 300 characters.').optional(),
});

export async function GET(req: Request) {
  const { member, expiresAt, setCookie, clearCookie } = await getAuthenticatedMember(req);
  if (!member || !expiresAt) {
    return jsonWithCors(req, { member: null }, { status: 200, setCookie: clearCookie ? clearSessionCookie() : null });
  }
  return jsonWithCors(req, { member: serializeMember(member, expiresAt) }, { status: 200, setCookie });
}

export async function PATCH(req: Request) {
  const blocked = assertAllowedOrigin(req);
  if (blocked) return blocked;

  const { member, expiresAt, setCookie, clearCookie } = await getAuthenticatedMember(req);
  if (!member || !expiresAt) {
    return jsonWithCors(req, { error: 'Please sign in again.' }, { status: 401, setCookie: clearCookie ? clearSessionCookie() : null });
  }

  const raw = await req.json().catch(() => null);
  const parsed = UpdateInput.safeParse(raw);
  if (!parsed.success) return jsonWithCors(req, { error: parsed.error.issues[0]?.message ?? 'Please check your details.' }, { status: 400 });

  const phoneNormalized = normalizePhone(parsed.data.phone);
  if (!phoneNormalized) return jsonWithCors(req, { error: 'Enter a valid mobile number (7–15 digits).' }, { status: 400 });

  const conflicts = await db
    .select({ email: m.email, phoneNormalized: m.phoneNormalized })
    .from(m)
    .where(and(ne(m.id, member.id), or(eq(m.email, parsed.data.email), eq(m.phoneNormalized, phoneNormalized))));
  if (conflicts.some((c) => c.email === parsed.data.email)) {
    return jsonWithCors(req, { error: 'Another account already uses this email.' }, { status: 409 });
  }
  if (conflicts.some((c) => c.phoneNormalized === phoneNormalized)) {
    return jsonWithCors(req, { error: 'Another account already uses this mobile number.' }, { status: 409 });
  }

  const [updated] = await db
    .update(m)
    .set({
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone,
      phoneNormalized,
      address: parsed.data.address ? parsed.data.address : null,
      lastSeenAt: new Date(),
    })
    .where(eq(m.id, member.id))
    .returning({
      id: m.id,
      name: m.name,
      email: m.email,
      phone: m.phone,
      address: m.address,
      createdAt: m.createdAt,
    });

  return jsonWithCors(req, { member: serializeMember(updated, expiresAt) }, { status: 200, setCookie });
}
