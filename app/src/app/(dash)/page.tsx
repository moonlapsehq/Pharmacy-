import type { Metadata } from 'next';
import Link from 'next/link';
import { FileSpreadsheet, ImagePlus, Newspaper, Plus } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { ActivityList } from '@/features/activity/components/activity-list';
import { recentActivity } from '@/features/activity/queries';
import { requireStaff } from '@/features/auth/dal';
import { postCounts } from '@/features/blog/queries';
import { can, ROLE_LABEL } from '@/features/auth/roles';
import { QuickActions } from '@/features/overview/components/quick-actions';
import { StatStrip } from '@/features/overview/components/stat-strip';
import { TeamCard } from '@/features/overview/components/team-card';
import { catalogCounts } from '@/features/products/queries';
import { PublishCard } from '@/features/publish/components/publish-card';
import { publishStatus } from '@/features/publish/queries';
import { countPendingInvites, listStaff, staffStatus } from '@/features/staff/queries';

export const metadata: Metadata = { title: 'Overview' };

/** The owner also sees the team and recent activity. */
async function ownerData() {
  const [staff, pendingInvites, activity] = await Promise.all([listStaff(), countPendingInvites(), recentActivity({ limit: 6 })]);
  return { active: staff.filter((s) => staffStatus(s) === 'active').length, pendingInvites, activity };
}

export default async function OverviewPage() {
  const me = await requireStaff();
  const owner = can(me.role, 'staff.manage');
  const [catalog, publish, team, posts] = await Promise.all([catalogCounts(), publishStatus(), owner ? ownerData() : null, postCounts()]);

  const quick = [
    { href: '/products/new', label: 'Add a product', hint: 'Name, price, photos', icon: Plus, show: true },
    { href: '/products/import', label: 'Import from Excel', hint: 'Add or update many at once', icon: FileSpreadsheet, show: can(me.role, 'products.import') },
    { href: '/products?status=no-photo', label: 'Add missing photos', hint: `${catalog.noPhoto} products without one`, icon: ImagePlus, show: catalog.noPhoto > 0 },
    { href: '/blog?view=review', label: 'Review blog posts', hint: `${posts.review} waiting for review`, icon: Newspaper, show: posts.review > 0 && can(me.role, 'blog.publish') },
  ].filter((q) => q.show);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Namaste, ${me.name.trim().split(/\s+/)[0]}`}
        description={
          <span className="flex flex-wrap gap-x-3">
            <span>Jaimini Pharmacy</span>
            <span className="text-ink-2">{ROLE_LABEL[me.role]}</span>
          </span>
        }
      />
      <PublishCard {...publish} />
      <StatStrip
        stats={[
          { label: 'On the website', value: catalog.live, href: '/products?status=published' },
          { label: 'Hidden', value: catalog.drafts, href: '/products?status=draft' },
          { label: 'No price', value: catalog.noPrice, href: '/products?status=no-price' },
          { label: 'No photo', value: catalog.noPhoto, href: '/products?status=no-photo' },
        ]}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          {team ? (
            <section className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold">Recent activity</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">The last changes made in the dashboard</p>
                </div>
                <Link href="/activity" className="shrink-0 text-sm font-semibold text-brand-text hover:underline">
                  See all
                </Link>
              </div>
              <ActivityList rows={team.activity} compact />
            </section>
          ) : (
            <section className="rounded-xl border border-border bg-card p-6 text-sm">
              <h2 className="text-base font-semibold">What you can do</h2>
              <p className="mt-1 text-ink-2">Add and edit products, prices and photos, and show or hide them on the website.</p>
            </section>
          )}
        </div>
        <div className="space-y-6">
          <QuickActions actions={quick} />
          {team && <TeamCard active={team.active} pendingInvites={team.pendingInvites} />}
        </div>
      </div>
    </div>
  );
}
