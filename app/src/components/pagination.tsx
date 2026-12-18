import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const linkCls = 'inline-flex h-9 items-center gap-1 rounded-lg border border-border bg-card px-3 font-medium text-ink-2 hover:border-border-strong hover:text-foreground';

/** Previous / next links that keep the page's filters (href builds the URL for a page number). */
export function Pagination({ page, pages, hasNext, href, prevLabel = 'Previous', nextLabel = 'Next' }: { page: number; pages?: number; hasNext: boolean; href: (page: number) => string; prevLabel?: string; nextLabel?: string }) {
  if (page <= 1 && !hasNext) return null;
  return (
    <nav className="flex items-center justify-between gap-3 text-sm" aria-label="Pages">
      <span className="num text-muted-foreground">{pages ? `Page ${page} of ${pages}` : `Page ${page}`}</span>
      <span className="flex gap-2">
        {page > 1 && (
          <Link className={linkCls} href={href(page - 1)}>
            <ChevronLeft size={15} /> {prevLabel}
          </Link>
        )}
        {hasNext && (
          <Link className={linkCls} href={href(page + 1)}>
            {nextLabel} <ChevronRight size={15} />
          </Link>
        )}
      </span>
    </nav>
  );
}
