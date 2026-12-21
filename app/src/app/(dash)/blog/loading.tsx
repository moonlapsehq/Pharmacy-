import { ChipsSkeleton, HeaderSkeleton, LoadingPage, PaginationSkeleton, Skeleton, TableSkeleton } from '@/components/skeletons';

// Blog: header, status chips and search, posts table, pagination.
export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton actions={1} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ChipsSkeleton count={6} />
        <div className="flex gap-2"><Skeleton className="h-10 w-48 rounded-lg" /><Skeleton className="h-10 w-20 rounded-lg" /></div>
      </div>
      <TableSkeleton rows={6} cols={5} />
      <PaginationSkeleton />
    </LoadingPage>
  );
}
