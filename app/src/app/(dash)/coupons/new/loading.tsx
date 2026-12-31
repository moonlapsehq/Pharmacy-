import { FormCardSkeleton, HeaderSkeleton, LoadingPage } from '@/components/skeletons';

export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton actions={0} back />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid gap-5">
          <FormCardSkeleton fields={2} />
          <FormCardSkeleton fields={4} />
        </div>
        <FormCardSkeleton fields={3} />
      </div>
    </LoadingPage>
  );
}
