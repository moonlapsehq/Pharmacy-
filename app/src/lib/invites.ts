import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db, t } from '@/db';
import { env } from '@/lib/env';

const INVITE_TTL_MS = 48 * 60 * 60 * 1000;
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Creates a one-time "set your password" link. Only the hash is stored; the link is shown once. */
export async function createInvite(tx: Tx, userId: string, createdBy: string | null) {
  const token = randomBytes(32).toString('base64url');
  // Any older unused link for this person stops working.
  await tx
    .update(t.staffInvitesInJaimini)
    .set({ usedAt: new Date() })
    .where(and(eq(t.staffInvitesInJaimini.userId, userId), isNull(t.staffInvitesInJaimini.usedAt)));
  await tx.insert(t.staffInvitesInJaimini).values({
    userId,
    createdBy,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + INVITE_TTL_MS),
  });
  return `${env.BETTER_AUTH_URL}/invite/${token}`;
}

/** Valid = right token, unused, not expired, person still active staff. */
export async function findValidInvite(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [row] = await db
    .select({ id: t.staffInvitesInJaimini.id, userId: t.usersInJaimini.id, name: t.usersInJaimini.name, email: t.usersInJaimini.email, role: t.usersInJaimini.role, banned: t.usersInJaimini.banned })
    .from(t.staffInvitesInJaimini)
    .innerJoin(t.usersInJaimini, eq(t.usersInJaimini.id, t.staffInvitesInJaimini.userId))
    .where(
      and(
        eq(t.staffInvitesInJaimini.tokenHash, hashToken(token)),
        isNull(t.staffInvitesInJaimini.usedAt),
        gt(t.staffInvitesInJaimini.expiresAt, new Date())
      )
    );
  if (!row || row.banned || row.role === 'customer') return null;
  return row;
}
