import { HeaderSkeleton, LoadingPage, PublishSkeleton, TableSkeleton } from '@/components/skeletons';

export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton />
      <PublishSkeleton />
      <TableSkeleton rows={5} cols={6} />
    </LoadingPage>
  );
}
