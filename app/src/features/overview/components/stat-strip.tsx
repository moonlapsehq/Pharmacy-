import Link from 'next/link';

/** Gantabya's stat strip: one sheet split by hairlines; each number opens the matching list. */
export function StatStrip({ stats }: { stats: { label: string; value: number; href: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-4">
      {stats.map((s) => (
        <Link key={s.label} href={s.href} className="group min-w-0 bg-card p-4 transition-colors hover:bg-surface-raised focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:p-5">
          <p className="truncate text-sm text-muted-foreground">{s.label}</p>
          <p className="display num mt-2 text-[26px] sm:text-[30px]">{s.value}</p>
          <p className="mt-1 text-xs text-muted-foreground group-hover:text-brand-text">View list →</p>
        </Link>
      ))}
    </div>
  );
}
