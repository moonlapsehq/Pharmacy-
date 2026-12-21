import 'server-only';
import { and, asc, count, desc, eq, gte, lt, not, sql, type SQL } from 'drizzle-orm';
import { db, t } from '@/db';
import { nepalToUtc } from '@/lib/format';
import type { MemberListQuery } from './schema';

const m = t.membersInJaimini;

// Outer-row references inside correlated subqueries must name the table in full so Postgres
// doesn't resolve a bare "id" to the subquery table's own id column.
const MEMBER_ID = sql.raw('"jaimini"."members"."id"');

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (ch) => `\\${ch}`);

// Matches the members_search_trgm index expression (migration 0010).
const SEARCH_TEXT = sql`(${m.name} || ' ' || ${m.email} || ' ' || ${m.phone} || ' ' || ${m.phoneNormalized} || ' ' || coalesce(${m.address}, ''))`;
const HAS_ACTIVE_SESSION = sql`exists (select 1 from jaimini.member_sessions s where s.member_id = ${MEMBER_ID} and s.expires_at > now())`;

const ORDER: Record<MemberListQuery['sort'], SQL[]> = {
  newest: [desc(m.createdAt)],
  oldest: [asc(m.createdAt)],
  active: [sql`${m.lastSeenAt} desc nulls last`],
  name: [asc(sql`lower(${m.name})`)],
  'name-desc': [desc(sql`lower(${m.name})`)],
};

function nextDayNepal(day: string): Date {
  const start = nepalToUtc(`${day}T00:00`);
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}

export async function listMembers(f: MemberListQuery) {
  const where: SQL[] = [];
  if (f.q) where.push(sql`${SEARCH_TEXT} ilike ${`%${escapeLike(f.q)}%`}`);
  if (f.status === 'active') where.push(eq(m.active, true));
  if (f.status === 'deactivated') where.push(eq(m.active, false));
  if (f.session === 'signed-in') where.push(HAS_ACTIVE_SESSION);
  if (f.session === 'expired') where.push(not(HAS_ACTIVE_SESSION));
  if (f.from) {
    const start = nepalToUtc(`${f.from}T00:00`);
    if (!Number.isNaN(start.getTime())) where.push(gte(m.createdAt, start));
  }
  if (f.to) {
    const end = nextDayNepal(f.to);
    if (!Number.isNaN(end.getTime())) where.push(lt(m.createdAt, end));
  }

  const predicate = where.length ? and(...where) : undefined;
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: m.id,
        name: m.name,
        email: m.email,
        phone: m.phone,
        phoneNormalized: m.phoneNormalized,
        address: m.address,
        active: m.active,
        createdAt: m.createdAt,
        lastLoginAt: m.lastLoginAt,
        lastSeenAt: m.lastSeenAt,
        sessionExpiresAt: sql<Date | null>`(select max(s.expires_at) from jaimini.member_sessions s where s.member_id = ${MEMBER_ID} and s.expires_at > now())`.mapWith((v) =>
          v ? new Date(v) : null
        ),
        activeSessions: sql<number>`(select count(*)::int from jaimini.member_sessions s where s.member_id = ${MEMBER_ID} and s.expires_at > now())`,
      })
      .from(m)
      .where(predicate)
      .orderBy(...ORDER[f.sort], asc(m.id))
      .limit(f.size)
      .offset((f.page - 1) * f.size),
    db.select({ total: count() }).from(m).where(predicate),
  ]);

  return { rows, total, pages: Math.max(1, Math.ceil(total / f.size)) };
}

export async function memberStats() {
  const [r] = await db
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`count(*) filter (where ${m.active})::int`,
      signedIn: sql<number>`count(*) filter (where ${HAS_ACTIVE_SESSION})::int`,
      joined30d: sql<number>`count(*) filter (where ${m.createdAt} >= now() - interval '30 days')::int`,
    })
    .from(m);
  return r;
}

export type MemberRow = Awaited<ReturnType<typeof listMembers>>['rows'][number];
