import { cn } from 'cn';

/** Loading placeholders. Each block copies the layout classes of the real component it stands in for. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('block animate-pulse rounded-md bg-foreground/[0.07] motion-reduce:animate-none', className)} />;
}

/** Wraps a page skeleton: screen readers hear "Loading" once instead of the empty shapes. */
export function LoadingPage({ children, label = 'Loading' }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="grid gap-6" role="status" aria-live="polite">
      <span className="sr-only">{label}…</span>
      {children}
    </div>
  );
}

/** PageHeader: title, one line of context, action buttons on the right. */
export function HeaderSkeleton({ actions = 1, back = false }: { actions?: number; back?: boolean }) {
  return (
    <div className="grid gap-3">
      {back && <Skeleton className="h-4 w-24" />}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="grid gap-2.5">
          <Skeleton className="h-8 w-48 sm:h-9" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        {actions > 0 && (
          <div className="flex gap-2">
            {Array.from({ length: actions }, (_, i) => (
              <Skeleton key={i} className="h-10 w-32 rounded-lg" />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** PublishCard: icon, two lines, button. */
export function PublishSkeleton() {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card px-5 py-4">
      <Skeleton className="size-10 rounded-lg" />
      <div className="grid flex-1 gap-2">
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-3.5 w-80 max-w-full" />
      </div>
      <Skeleton className="h-10 w-36 rounded-lg" />
    </div>
  );
}

/** ProductFilters: search row, then the filter row with Apply. */
export function FiltersSkeleton() {
  const field = (w = 'w-16') => (
    <div className="grid gap-1.5">
      <Skeleton className={cn('h-3.5', w)} />
      <Skeleton className="h-10 rounded-lg" />
    </div>
  );
  return (
    <div className="grid gap-3 rounded-xl border border-border bg-card p-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        {field()}
        {field('w-20')}
        {field('w-24')}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))_auto]">
        {field()}
        {field('w-20')}
        {field('w-14')}
        {field('w-16')}
        {field('w-16')}
        <Skeleton className="h-10 w-20 self-end rounded-lg" />
      </div>
    </div>
  );
}

/** A data table: header row and body rows. `thumb` adds the small photo column of the products table. */
export function TableSkeleton({ rows = 8, cols = 4, thumb = false, check = false }: { rows?: number; cols?: number; thumb?: boolean; check?: boolean }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-4 border-b border-border px-4 py-3">
        {check && <Skeleton className="size-4 rounded" />}
        {thumb && <span className="w-10" />}
        {Array.from({ length: cols }, (_, i) => (
          <Skeleton key={i} className={cn('h-3.5', i === 0 ? 'w-24 flex-[2]' : 'w-14 flex-1')} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-4 border-b border-border px-4 py-3.5 last:border-b-0">
          {check && <Skeleton className="size-4 rounded" />}
          {thumb && <Skeleton className="size-10 rounded-lg" />}
          {Array.from({ length: cols }, (_, i) =>
            i === 0 ? (
              <div key={i} className="grid flex-[2] gap-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-24" />
              </div>
            ) : (
              <div key={i} className="flex flex-1">
                <Skeleton className={cn('h-4', i === cols - 1 ? 'w-20 rounded-full' : 'w-3/4')} />
              </div>
            )
          )}
        </div>
      ))}
    </div>
  );
}

/** StatStrip: four numbers in one bordered strip. */
export function StatsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="grid gap-3 bg-card p-4 sm:p-5">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-8 w-14" />
        </div>
      ))}
    </div>
  );
}

/** A card with a title and a list of lines (activity, quick actions, team). */
export function ListCardSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-14" />
      </div>
      <div className="grid gap-4 p-5">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <div className="grid flex-1 gap-2">
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A form card: labelled fields. */
export function FormCardSkeleton({ fields = 5, title = true }: { fields?: number; title?: boolean }) {
  return (
    <div className="grid gap-5 rounded-xl border border-border bg-card p-5">
      {title && <Skeleton className="h-5 w-40" />}
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="grid gap-2">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className={cn('rounded-lg', i === fields - 1 && fields > 3 ? 'h-24' : 'h-10')} />
        </div>
      ))}
    </div>
  );
}

/** Filter chips above a list (blog status, activity kinds). */
export function ChipsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="flex flex-wrap gap-2">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-8 w-24 rounded-full" />
      ))}
    </div>
  );
}

/** Pagination: summary on the left, buttons on the right. */
export function PaginationSkeleton() {
  return (
    <div className="flex items-center justify-between gap-3">
      <Skeleton className="h-4 w-40" />
      <div className="flex gap-2">
        <Skeleton className="h-8 w-20 rounded-lg" />
        <Skeleton className="h-8 w-20 rounded-lg" />
      </div>
    </div>
  );
}
