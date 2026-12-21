import 'server-only';
import { and, eq, lte } from 'drizzle-orm';
import { db, t } from '@/db';
import { env } from '@/lib/env';
import { hashToken, newOpaqueToken } from './crypto';
import { requestIp } from './rate-limit';

export const MEMBER_COOKIE = 'jp_member_session';
export const MEMBER_SESSION_TTL_SEC = 60 * 60 * 24 * 30; // 30 days
export const MEMBER_SESSION_TTL_MS = MEMBER_SESSION_TTL_SEC * 1000;
export const MEMBER_SESSION_SLIDE_AFTER_MS = 60 * 60 * 24 * 1000; // slide once per 24h of activity

const m = t.membersInJaimini;
const s = t.memberSessionsInJaimini;

const isSecure = () => env.BETTER_AUTH_URL.startsWith('https://');

export function buildSessionCookie(token: string): string {
  const parts = [
    `${MEMBER_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/api/member',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${MEMBER_SESSION_TTL_SEC}`,
  ];
  if (isSecure()) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie(): string {
  const parts = [`${MEMBER_COOKIE}=`, 'Path=/api/member', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isSecure()) parts.push('Secure');
  return parts.join('; ');
}

export function readCookieToken(req: Request): string | null {
  const raw = req.headers.get('cookie');
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (name !== MEMBER_COOKIE) continue;
    const value = part.slice(idx + 1).trim();
    if (!value) return null;
    try {
      const decoded = decodeURIComponent(value);
      return /^[A-Za-z0-9_-]{43}$/.test(decoded) ? decoded : null;
    } catch {
      return null;
    }
  }
  return null;
}

export type PublicMember = {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  createdAt: string;
  sessionExpiresAt: string;
};

export function serializeMember(
  row: { id: string; name: string; email: string; phone: string; address: string | null; createdAt: Date },
  sessionExpiresAt: Date
): PublicMember {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    address: row.address ?? '',
    createdAt: row.createdAt.toISOString(),
    sessionExpiresAt: sessionExpiresAt.toISOString(),
  };
}

/** Creates a fresh 30-day rolling session and removes any already-expired sessions for this member. */
export async function createMemberSession(memberId: string, req: Request) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + MEMBER_SESSION_TTL_MS);
  const token = newOpaqueToken();
  const tokenHash = hashToken(token);
  const ipAddress = requestIp(req);
  const userAgent = (req.headers.get('user-agent') ?? '').slice(0, 300) || null;

  await db.delete(s).where(and(eq(s.memberId, memberId), lte(s.expiresAt, now)));
  await db.insert(s).values({
    memberId,
    tokenHash,
    expiresAt,
    lastSeenAt: now,
    ipAddress,
    userAgent,
  });

  return { cookie: buildSessionCookie(token), expiresAt };
}

/**
 * Validates the `jp_member_session` cookie against Postgres.
 * Slides `expires_at` forward by 30 days once per 24h of activity.
 */
export async function getAuthenticatedMember(req: Request) {
  const token = readCookieToken(req);
  if (!token) return { member: null, sessionId: null, expiresAt: null, setCookie: null, clearCookie: false };

  const tokenHash = hashToken(token);
  const [row] = await db
    .select({
      sessionId: s.id,
      expiresAt: s.expiresAt,
      lastSeenAt: s.lastSeenAt,
      memberId: m.id,
      name: m.name,
      email: m.email,
      phone: m.phone,
      address: m.address,
      active: m.active,
      createdAt: m.createdAt,
    })
    .from(s)
    .innerJoin(m, eq(m.id, s.memberId))
    .where(eq(s.tokenHash, tokenHash));

  const now = new Date();
  if (!row || row.expiresAt <= now || !row.active) {
    if (row) await db.delete(s).where(eq(s.id, row.sessionId));
    return { member: null, sessionId: null, expiresAt: null, setCookie: null, clearCookie: true };
  }

  let expiresAt = row.expiresAt;
  let setCookie: string | null = null;
  if (now.getTime() - row.lastSeenAt.getTime() >= MEMBER_SESSION_SLIDE_AFTER_MS) {
    expiresAt = new Date(now.getTime() + MEMBER_SESSION_TTL_MS);
    await Promise.all([
      db.update(s).set({ expiresAt, lastSeenAt: now }).where(eq(s.id, row.sessionId)),
      db.update(m).set({ lastSeenAt: now }).where(eq(m.id, row.memberId)),
    ]);
    setCookie = buildSessionCookie(token);
  }

  return {
    member: {
      id: row.memberId,
      name: row.name,
      email: row.email,
      phone: row.phone,
      address: row.address,
      active: row.active,
      createdAt: row.createdAt,
    },
    sessionId: row.sessionId,
    expiresAt,
    setCookie,
    clearCookie: false,
  };
}
