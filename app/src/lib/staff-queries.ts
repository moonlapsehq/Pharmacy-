import 'server-only';
import { and, desc, eq, gt, isNull, ne, sql } from 'drizzle-orm';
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

export async function recentActivity(limit: number, offset = 0) {
  const actor = sql`(select name from jaimini.users x where x.id::text = ${t.auditLogInJaimini.actorId})`;
  return db
    .select({
      id: t.auditLogInJaimini.id,
      at: t.auditLogInJaimini.at,
      actorName: sql<string | null>`${actor}`,
      actorRole: t.auditLogInJaimini.actorRole,
      action: t.auditLogInJaimini.action,
      tableName: t.auditLogInJaimini.tableName,
      rowId: t.auditLogInJaimini.rowId,
      before: t.auditLogInJaimini.before,
      after: t.auditLogInJaimini.after,
      ip: t.auditLogInJaimini.ip,
      subjectName: sql<string | null>`(select name from jaimini.users x where x.id::text = coalesce(${t.auditLogInJaimini.after}->>'user_id', ${t.auditLogInJaimini.before}->>'user_id', case when ${t.auditLogInJaimini.tableName} = 'users' then ${t.auditLogInJaimini.rowId} end))`,
    })
    .from(t.auditLogInJaimini)
    .orderBy(desc(t.auditLogInJaimini.id))
    .limit(limit)
    .offset(offset);
}

export async function getUserRole(id: string) {
  const [r] = await db.select({ role: u.role, banned: u.banned }).from(u).where(eq(u.id, id));
  return r ?? null;
}
