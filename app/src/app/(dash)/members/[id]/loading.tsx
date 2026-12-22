import { HeaderSkeleton, ListCardSkeleton, LoadingPage, Skeleton, TableSkeleton } from '@/components/skeletons';

export default function Loading() {
  return (
    <LoadingPage label="Loading member profile">
      <Skeleton className="h-4 w-32" />
      <HeaderSkeleton actions={2} />
      <TableSkeleton rows={4} cols={5} />
      <ListCardSkeleton rows={3} />
    </LoadingPage>
  );
}
