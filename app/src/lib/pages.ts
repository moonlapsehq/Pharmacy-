/** Page numbers to show: the first, the last and two either side of the current page, '…' for gaps. */
export function pageWindow(page: number, pages: number): (number | '…')[] {
  const keep = new Set([1, pages]);
  for (let n = page - 2; n <= page + 2; n++) if (n >= 1 && n <= pages) keep.add(n);
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  sorted.forEach((n, i) => {
    const gap = i > 0 ? n - sorted[i - 1] : 1;
    if (gap === 2) out.push(n - 1); // a gap of one page: show the page, not '…'
    else if (gap > 2) out.push('…');
    out.push(n);
  });
  return out;
}

const fmt = new Intl.NumberFormat('en-IN');

/** "Showing 51–100 of 12,345" */
export function showing(page: number, size: number, total: number) {
  if (total === 0) return 'Nothing to show';
  const from = (page - 1) * size + 1;
  return `Showing ${fmt.format(from)}–${fmt.format(Math.min(page * size, total))} of ${fmt.format(total)}`;
}
