import { FiltersSkeleton, HeaderSkeleton, LoadingPage, PaginationSkeleton, StatsSkeleton, TableSkeleton } from '@/components/skeletons';

export default function Loading() {
  return (
    <LoadingPage label="Loading members">
      <HeaderSkeleton actions={0} />
      <StatsSkeleton />
      <FiltersSkeleton />
      <TableSkeleton rows={8} cols={5} />
      <PaginationSkeleton />
    </LoadingPage>
  );
}
