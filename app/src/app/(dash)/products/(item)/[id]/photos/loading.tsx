import { Skeleton } from '@/components/skeletons';

// Photos tab: note and button, then photo tiles.
export default function Loading() {
  return (
    <div className="grid gap-4" role="status" aria-live="polite">
      <span className="sr-only">Loading photos…</span>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-4 w-96 max-w-full" />
        <Skeleton className="h-10 w-32 rounded-lg" />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="aspect-square rounded-xl" />
        ))}
      </div>
    </div>
  );
}
