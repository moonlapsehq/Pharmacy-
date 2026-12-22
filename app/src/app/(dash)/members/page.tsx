import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { Pagination } from '@/components/pagination';
import { requireStaff } from '@/features/auth/dal';
import { can } from '@/features/auth/roles';
import { MemberFilters } from '@/features/members/components/member-filters';
import { MemberTable } from '@/features/members/components/member-table';
import { listMembers, memberStats } from '@/features/members/queries';
import { MemberListQuery, memberListHref } from '@/features/members/schema';
import { StatStrip } from '@/features/overview/components/stat-strip';
import { plural } from '@/lib/format';
import { showing } from '@/lib/pages';

export const metadata: Metadata = { title: 'Members' };

export default async function MembersPage({ searchParams }: PageProps<'/members'>) {
  const me = await requireStaff('members.view');
  const query = MemberListQuery.parse(await searchParams);
  const [{ rows, total, pages }, stats] = await Promise.all([listMembers(query), memberStats()]);
  const canManage = can(me.role, 'members.manage');
  const filtered = memberListHref({ ...query, page: 1 }) !== '/members';

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Members"
        description={`${plural(total, 'member')} · storefront accounts with 30-day rolling sessions`}
      />
      <StatStrip
        stats={[
          { label: 'Total members', value: stats.total, href: '/members' },
          { label: 'Signed in (30d)', value: stats.signedIn, href: '/members?session=signed-in' },
          { label: 'Pending orders', value: stats.pendingOrders, href: '/members?orders=pending' },
          { label: 'Joined last 30 days', value: stats.joined30d, href: '/members?sort=newest' },
        ]}
      />
      <MemberFilters key={memberListHref(query)} query={query} />
      <MemberTable
        canManage={canManage}
        filtered={filtered}
        rows={rows.map((r) => ({
          id: r.id,
          name: r.name,
          email: r.email,
          phone: r.phone,
          phoneNormalized: r.phoneNormalized,
          address: r.address,
          active: r.active,
          createdAt: r.createdAt.toISOString(),
          lastLoginAt: r.lastLoginAt?.toISOString() ?? null,
          lastSeenAt: r.lastSeenAt?.toISOString() ?? null,
          sessionExpiresAt: r.sessionExpiresAt?.toISOString() ?? null,
          activeSessions: r.activeSessions,
          orderCount: r.orderCount,
          pendingOrders: r.pendingOrders,
        }))}
      />
      <Pagination
        page={query.page}
        pages={pages}
        hasNext={query.page < pages}
        href={(page) => memberListHref({ ...query, page })}
        summary={showing(query.page, query.size, total)}
      />
    </div>
  );
}
