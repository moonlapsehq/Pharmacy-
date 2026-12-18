import type { Metadata } from 'next';
import Link from 'next/link';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/page-header';
import { Pagination } from '@/components/pagination';
import { requireStaff } from '@/features/auth/dal';
import { ActivityList } from '@/features/activity/components/activity-list';
import { ACTIVITY_AREAS, recentActivity, type ActivityArea } from '@/features/activity/queries';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Activity log' };
const PAGE = 50;
const AREAS = Object.keys(ACTIVITY_AREAS) as [ActivityArea, ...ActivityArea[]];

const Query = z.object({
  area: z.enum(AREAS).catch('all'),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

const href = (area: ActivityArea, page = 1) => {
  const u = new URLSearchParams();
  if (area !== 'all') u.set('area', area);
  if (page > 1) u.set('page', String(page));
  return `/activity${u.size ? `?${u}` : ''}`;
};

export default async function ActivityPage({ searchParams }: PageProps<'/activity'>) {
  await requireStaff('audit.view');
  const { area, page } = Query.parse(await searchParams);
  const rows = await recentActivity({ limit: PAGE + 1, offset: (page - 1) * PAGE, area });

  return (
    <div className="grid gap-6">
      <PageHeader title="Activity log" description="Every change in the dashboard, who made it and when. Nobody can edit or delete these records." />
      <nav aria-label="Filter by area" className="flex flex-wrap gap-2">
        {AREAS.map((a) => (
          <Link
            key={a}
            href={href(a)}
            aria-current={a === area ? 'page' : undefined}
            className={cn('rounded-full border px-3 py-1 text-sm font-medium', a === area ? 'border-primary bg-brand-surface text-brand-text' : 'border-border bg-card text-ink-2 hover:border-border-strong')}
          >
            {ACTIVITY_AREAS[a].label}
          </Link>
        ))}
      </nav>
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <ActivityList rows={rows.slice(0, PAGE)} empty={area === 'all' ? 'Nothing has changed yet.' : 'Nothing here yet.'} />
      </section>
      <Pagination page={page} hasNext={rows.length > PAGE} href={(p) => href(area, p)} prevLabel="Newer" nextLabel="Older" />
    </div>
  );
}
