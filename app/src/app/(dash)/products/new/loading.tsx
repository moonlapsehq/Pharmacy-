import { FormCardSkeleton, HeaderSkeleton, LoadingPage } from '@/components/skeletons';

// New product: header, form beside its side panel.
export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton back actions={0} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-6"><FormCardSkeleton fields={4} /><FormCardSkeleton fields={3} /></div>
        <FormCardSkeleton fields={3} />
      </div>
    </LoadingPage>
  );
}
