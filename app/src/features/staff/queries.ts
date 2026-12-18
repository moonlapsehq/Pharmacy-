import 'server-only';
import { and, gt, isNull, ne, sql } from 'drizzle-orm';
import { db, t } from '@/db';

const u = t.usersInJaimini;

// Outer-row references inside subqueries must name the table in full: in a one-table query Drizzle
// writes a column as a bare "id", which the subquery would read as its OWN id column.
const USER_ID = sql.raw('"jaimini"."users"."id"');

export async function listStaff() {
  return db
    .select({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      banned: u.banned,
      createdAt: u.createdAt,
      lastSignIn: sql<Date | null>`(select max(s.created_at) from jaimini.sessions s where s.user_id = ${USER_ID})`.mapWith((v) => (v ? new Date(v) : null)),
      hasPassword: sql<boolean>`exists (select 1 from jaimini.accounts a where a.user_id = ${USER_ID} and a.provider_id = 'credential')`,
      pendingInvite: sql<boolean>`exists (select 1 from jaimini.staff_invites i where i.user_id = ${USER_ID} and i.used_at is null and i.expires_at > now())`,
    })
    .from(u)
    .where(ne(u.role, 'customer'))
    .orderBy(u.banned, u.name);
}

export async function countPendingInvites() {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(t.staffInvitesInJaimini)
    .where(and(isNull(t.staffInvitesInJaimini.usedAt), gt(t.staffInvitesInJaimini.expiresAt, new Date())));
  return r.n;
}
export type StaffMember = Awaited<ReturnType<typeof listStaff>>[number];

/** Status shown on the staff list: deactivated, waiting for them to use their link, or active. */
export function staffStatus(m: { banned: boolean; hasPassword: boolean; pendingInvite: boolean }) {
  if (m.banned) return 'deactivated' as const;
  if (!m.hasPassword) return m.pendingInvite ? ('link-sent' as const) : ('link-expired' as const);
  return 'active' as const;
}
