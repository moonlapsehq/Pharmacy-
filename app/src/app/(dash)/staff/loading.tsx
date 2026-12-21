import { HeaderSkeleton, LoadingPage, TableSkeleton } from '@/components/skeletons';

// Staff: header with Add button, team table.
export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton actions={1} />
      <TableSkeleton rows={4} cols={5} />
    </LoadingPage>
  );
}
