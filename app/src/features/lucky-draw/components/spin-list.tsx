import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime } from '@/lib/format';

export type StaffSpin = {
  id: string;
  label: string;
  state: 'try_again' | 'waiting' | 'used' | 'expired';
  spunAt: string;
  expiresAt: string | null;
  usedAt: string | null;
  orderRef: string | null;
  member?: { id: string; name: string };
};

const STATE: Record<StaffSpin['state'], { text: string; variant: 'secondary' | 'default' | 'in' | 'out' }> = {
  try_again: { text: 'No prize', variant: 'secondary' },
  waiting: { text: 'Not used yet', variant: 'default' },
  used: { text: 'Used', variant: 'in' },
  expired: { text: 'Expired', variant: 'out' },
};

/** Spins with what each prize became. Read-only: staff can't hand out or change prizes. */
export function SpinList({ spins, showMember = false }: { spins: StaffSpin[]; showMember?: boolean }) {
  if (!spins.length) return <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No spins yet.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Spun</TableHead>
            {showMember && <TableHead>Member</TableHead>}
            <TableHead>Prize</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Used on</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {spins.map((s) => (
            <TableRow key={s.id}>
              <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(s.spunAt)}</TableCell>
              {showMember && (
                <TableCell fill>
                  {s.member ? (
                    <Link href={`/members/${s.member.id}`} title={s.member.name} className="block truncate font-medium hover:text-brand-text hover:underline">
                      {s.member.name}
                    </Link>
                  ) : null}
                </TableCell>
              )}
              <TableCell className="font-medium">{s.label}</TableCell>
              <TableCell>
                <Badge variant={STATE[s.state].variant}>{STATE[s.state].text}</Badge>
                {s.state === 'waiting' && s.expiresAt && <span className="block text-xs text-muted-foreground xl:ml-2 xl:inline">until {formatDateTime(s.expiresAt)}</span>}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {s.orderRef ? <span className="num font-medium">#{s.orderRef}</span> : s.usedAt ? <span className="text-muted-foreground">{formatDateTime(s.usedAt)}</span> : <span className="text-muted-foreground">—</span>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
