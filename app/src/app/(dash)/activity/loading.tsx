import { ChipsSkeleton, HeaderSkeleton, ListCardSkeleton, LoadingPage, PaginationSkeleton } from '@/components/skeletons';

// Activity log: header, kind chips, list, pagination.
export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton actions={0} />
      <ChipsSkeleton count={5} />
      <ListCardSkeleton rows={10} />
      <PaginationSkeleton />
    </LoadingPage>
  );
}
