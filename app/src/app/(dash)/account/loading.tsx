import { FormCardSkeleton, HeaderSkeleton, LoadingPage } from '@/components/skeletons';

// Your account: profile and password forms.
export default function Loading() {
  return (
    <LoadingPage>
      <HeaderSkeleton actions={0} />
      <div className="grid max-w-2xl gap-6"><FormCardSkeleton fields={2} /><FormCardSkeleton fields={3} /></div>
    </LoadingPage>
  );
}
