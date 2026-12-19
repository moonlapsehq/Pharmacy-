import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatShortDateTime } from '@/lib/format';
import { liveState, type PostStatus as Status } from '../workflow';
import { PostStatus } from './post-status';

type Row = { id: string; title: string; status: Status; publishAt: Date | null; labels: string[]; updatedAt: Date; author: string | null };

export function PostTable({ rows }: { rows: Row[] }) {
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
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
