import { FormCardSkeleton, HeaderSkeleton, ListCardSkeleton, LoadingPage } from '@/components/skeletons';

// One category: details form beside its subcategories.
export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton back actions={1} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <FormCardSkeleton fields={4} />
        <ListCardSkeleton rows={3} />
      </div>
    </LoadingPage>
  );
}
