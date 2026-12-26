import { FormCardSkeleton, HeaderSkeleton, ListCardSkeleton, LoadingPage } from '@/components/skeletons';

export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton actions={0} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <FormCardSkeleton fields={1} />
        <ListCardSkeleton rows={6} />
      </div>
    </LoadingPage>
  );
}
