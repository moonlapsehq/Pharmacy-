import { HeaderSkeleton, ListCardSkeleton, LoadingPage, PublishSkeleton, StatsSkeleton } from '@/components/skeletons';

// Overview: header, publish card, numbers, activity beside quick actions.
export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton actions={0} />
      <PublishSkeleton />
      <StatsSkeleton />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2"><ListCardSkeleton rows={6} /></div>
        <ListCardSkeleton rows={3} />
      </div>
    </LoadingPage>
  );
}
