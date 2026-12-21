import { FormCardSkeleton, HeaderSkeleton, LoadingPage, Skeleton } from '@/components/skeletons';

// Post editor: title and text on the left, publish and settings panel on the right.
export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton back actions={1} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-4"><Skeleton className="h-14 rounded-xl" /><div className="grid gap-3 rounded-xl border border-border bg-card p-5"><Skeleton className="h-9 rounded-lg" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-4/5" /><Skeleton className="h-48 rounded-lg" /><Skeleton className="h-4 w-3/4" /></div></div>
        <div className="grid gap-4"><FormCardSkeleton fields={2} /><FormCardSkeleton fields={3} /></div>
      </div>
    </LoadingPage>
  );
}
