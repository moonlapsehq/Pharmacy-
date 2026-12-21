import { FiltersSkeleton, HeaderSkeleton, LoadingPage, PaginationSkeleton, PublishSkeleton, TableSkeleton } from '@/components/skeletons';

// Products list: header, publish card, filters, table with photos, pagination.
export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton actions={2} />
      <PublishSkeleton />
      <FiltersSkeleton />
      <TableSkeleton rows={8} cols={5} thumb check />
      <PaginationSkeleton />
    </LoadingPage>
  );
}
