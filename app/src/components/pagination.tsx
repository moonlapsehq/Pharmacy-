import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { pageWindow } from '@/lib/pages';

const linkCls = 'inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-lg border border-border bg-card px-3 font-medium text-ink-2 hover:border-border-strong hover:text-foreground';
const currentCls = 'inline-flex h-9 min-w-9 items-center justify-center rounded-lg border border-primary bg-primary px-3 font-semibold text-primary-foreground';

/**
 * Page links that keep the page's filters (href builds the URL for a page number). With `pages` known it
 * shows numbered pages (1 … 4 5 6 … 200); otherwise only Previous / Next.
 */
export function Pagination({ page, pages, hasNext, href, prevLabel = 'Previous', nextLabel = 'Next', summary }: { page: number; pages?: number; hasNext: boolean; href: (page: number) => string; prevLabel?: string; nextLabel?: string; summary?: string }) {
  if (page <= 1 && !hasNext) return summary ? <p className="num text-sm text-muted-foreground">{summary}</p> : null;
  return (
    <nav className="flex flex-wrap items-center justify-between gap-3 text-sm" aria-label="Pages">
      <span className="num text-muted-foreground">{summary ?? (pages ? `Page ${page} of ${pages}` : `Page ${page}`)}</span>
      <span className="flex flex-wrap gap-1.5">
        {page > 1 && (
          <Link className={linkCls} href={href(page - 1)} aria-label={prevLabel}>
            <ChevronLeft size={15} /> <span className="max-sm:sr-only">{prevLabel}</span>
          </Link>
        )}
        {pages &&
          pageWindow(page, pages).map((n, i) =>
            n === '…' ? (
              <span key={`gap-${i}`} className="inline-flex h-9 items-center px-1 text-muted-foreground" aria-hidden="true">
                …
              </span>
            ) : n === page ? (
              <span key={n} className={`${currentCls} num`} aria-current="page">
                {n}
              </span>
            ) : (
              <Link key={n} className={`${linkCls} num max-sm:hidden`} href={href(n)} aria-label={`Page ${n}`}>
                {n}
              </Link>
            )
          )}
        {hasNext && (
          <Link className={linkCls} href={href(page + 1)} aria-label={nextLabel}>
            <span className="max-sm:sr-only">{nextLabel}</span> <ChevronRight size={15} />
          </Link>
        )}
      </span>
    </nav>
  );
}
