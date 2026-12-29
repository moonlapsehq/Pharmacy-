import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatShortDateTime } from '@/lib/format';
import { liveState, type PostStatus as Status } from '../workflow';
import { PostShare } from './post-share';
import { PostStatus } from './post-status';

type Row = { id: string; title: string; slug: string; status: Status; publishAt: Date | null; labels: string[]; updatedAt: Date; author: string | null };

/** `site`: the website's address. `lastPublishAt`: when the website was last rebuilt (a live post is on it only if it went live before that). */
export function PostTable({ rows, site, lastPublishAt }: { rows: Row[]; site: string; lastPublishAt: Date | null }) {
  const now = new Date();
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Title</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="hidden md:table-cell">Author</TableHead>
            <TableHead className="hidden lg:table-cell">Labels</TableHead>
            <TableHead>Date</TableHead>
            <TableHead>
              <span className="sr-only">Share</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const state = liveState(r, now);
            const date = (state === 'live' || state === 'scheduled') && r.publishAt ? r.publishAt : r.updatedAt;
            return (
              <TableRow key={r.id}>
                <TableCell className="max-w-[22rem] font-medium">
                  <Link href={`/blog/${r.id}`} className="line-clamp-2 hover:underline">
                    {r.title}
                  </Link>
                </TableCell>
                <TableCell>
                  <PostStatus state={state} />
                </TableCell>
                <TableCell className="hidden text-ink-2 md:table-cell">{r.author ?? 'Former staff'}</TableCell>
                <TableCell className="hidden max-w-[16rem] truncate text-ink-2 lg:table-cell">{r.labels.join(', ')}</TableCell>
                <TableCell className="num whitespace-nowrap text-ink-2">
                  <span className="sr-only">{state === 'live' ? 'Published' : state === 'scheduled' ? 'Goes live' : 'Changed'} </span>
                  {formatShortDateTime(date)}
                </TableCell>
                <TableCell className="text-right">
                  {state === 'live' && (
                    <PostShare url={`${site}/blog/${r.slug}/`} title={r.title} onSite={!!(lastPublishAt && r.publishAt && r.publishAt <= lastPublishAt)} />
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
