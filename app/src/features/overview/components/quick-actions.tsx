import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';

export function QuickActions({ actions }: { actions: { href: string; label: string; hint: string; icon: LucideIcon }[] }) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold">Quick actions</h2>
      <div className="grid gap-2">
        {actions.map((q) => (
          <Link key={q.href} href={q.href} className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:border-border-strong focus-visible:outline-2 focus-visible:outline-primary">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-surface text-brand-text">
              <q.icon size={18} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{q.label}</span>
              <span className="block truncate text-xs text-muted-foreground">{q.hint}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
