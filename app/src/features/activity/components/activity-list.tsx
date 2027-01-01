import { formatDateTime, formatShortDateTime } from '@/lib/format';
import { describe } from '../describe';
import { actorLabel, type ActivityRow } from '../queries';

/** Who did what, newest first. `compact` is the overview's short version. */
export function ActivityList({ rows, compact, empty = 'Nothing has changed yet.' }: { rows: ActivityRow[]; compact?: boolean; empty?: string }) {
  if (!rows.length) return <p className="px-5 py-10 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y divide-border">
      {rows.map((r) => (
        <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-5 py-3 text-sm">
          <span className="min-w-0 wrap-anywhere">
            <span className="font-medium">{actorLabel(r)}</span> <span className="text-ink-2">· {describe(r)}</span>
          </span>
          <time dateTime={r.at.toISOString()} className="num shrink-0 text-xs text-muted-foreground">
            {compact ? formatShortDateTime(r.at) : formatDateTime(r.at)}
          </time>
        </li>
      ))}
    </ul>
  );
}
