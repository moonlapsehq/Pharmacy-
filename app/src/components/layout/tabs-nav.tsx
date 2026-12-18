'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

/** Tabs that are pages (each has its own URL), for detail screens split into sections. */
export function TabsNav({ items, label }: { items: { href: string; label: string; count?: number }[]; label: string }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="-mb-px flex gap-1 overflow-x-auto border-b border-border">
      {items.map((t) => {
        const active = path === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative inline-flex h-10 shrink-0 items-center gap-2 px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
              active ? 'text-foreground after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t.label}
            {t.count !== undefined && <span className="num rounded-full bg-foreground/5 px-1.5 text-xs text-ink-2">{t.count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
