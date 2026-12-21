import { FormCardSkeleton, HeaderSkeleton, LoadingPage, Skeleton } from '@/components/skeletons';

// One product: back link, name, tabs, then the form beside its side panel.
export default function Loading() {
  return (
    <LoadingPage>
      <div className="grid gap-4">
        <HeaderSkeleton back actions={1} />
        <div className="flex gap-6 border-b border-border pb-3"><Skeleton className="h-4 w-14" /><Skeleton className="h-4 w-16" /></div>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-6"><FormCardSkeleton fields={4} /><FormCardSkeleton fields={3} /></div>
        <FormCardSkeleton fields={3} />
      </div>
    </LoadingPage>
  );
}
