import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { describe } from '@/lib/activity';
import { requireStaff } from '@/lib/dal';
import { recentActivity } from '@/lib/staff-queries';

export const metadata: Metadata = { title: 'Activity log' };
const PAGE = 50;

export default async function ActivityPage({ searchParams }: PageProps<'/activity'>) {
  await requireStaff('audit.view');
  const raw = Number((await searchParams).page);
  const page = Number.isInteger(raw) && raw > 0 && raw < 10_000 ? raw : 1;
  const rows = await recentActivity(PAGE + 1, (page - 1) * PAGE);

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="display text-[26px] sm:text-[30px]">Activity log</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Every change in the dashboard, who made it and when. Nobody can edit or delete these records.</p>
      </header>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Who</TableHead>
              <TableHead>What</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, PAGE).map((r) => (
              <TableRow key={r.id}>
                <TableCell className="whitespace-nowrap text-sm text-slate-600">{r.at.toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu' })}</TableCell>
                <TableCell className="text-sm">{r.actorName ?? (r.actorRole === 'cli' ? 'Setup script' : 'System')}</TableCell>
                <TableCell className="text-sm">{describe(r)}</TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="py-8 text-center text-sm text-slate-500">
                  Nothing has changed yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex gap-2">
        {page > 1 && (
          <Button variant="outline" nativeButton={false} render={<Link href={`/activity?page=${page - 1}`} />}>
            Newer
          </Button>
        )}
        {rows.length > PAGE && (
          <Button variant="outline" nativeButton={false} render={<Link href={`/activity?page=${page + 1}`} />}>
            Older
          </Button>
        )}
      </div>
    </div>
  );
}
