import { HeaderSkeleton, LoadingPage, PaginationSkeleton, Skeleton, TableSkeleton } from '@/components/skeletons';

// Categories: header, search, table, pagination.
export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton actions={1} />
      <div className="flex gap-2 rounded-xl border border-border bg-card p-3"><Skeleton className="h-10 flex-1 rounded-lg" /><Skeleton className="h-10 w-24 rounded-lg" /></div>
      <TableSkeleton rows={8} cols={4} />
      <PaginationSkeleton />
    </LoadingPage>
  );
}
