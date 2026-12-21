import { FormCardSkeleton, HeaderSkeleton, LoadingPage, PublishSkeleton, Skeleton } from '@/components/skeletons';

// Home banner: publish card, then one card per screen (preview on top, then the form).
export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton actions={0} />
      <PublishSkeleton />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="grid gap-3">
            <Skeleton className="aspect-[12/5] w-full rounded-xl" />
            <FormCardSkeleton fields={3} />
          </div>
        ))}
      </div>
    </LoadingPage>
  );
}
