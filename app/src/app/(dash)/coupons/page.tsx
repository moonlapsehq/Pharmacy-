import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { requireStaff } from '@/features/auth/dal';
import { CouponStatusBadge } from '@/features/coupons/components/coupon-status-badge';
import { couponLabel } from '@/features/coupons/coupons';
import { listCoupons } from '@/features/coupons/queries';
import { PublishCard } from '@/features/publish/components/publish-card';
import { publishStatus } from '@/features/publish/queries';
import { formatRs, formatShortDateTime } from '@/lib/format';

export const metadata: Metadata = { title: 'Coupons' };

export default async function CouponsPage() {
  await requireStaff('coupons.manage');
  const [coupons, publish] = await Promise.all([listCoupons(), publishStatus()]);
  const add = (
    <Button nativeButton={false} render={<Link href="/coupons/new" />}>
      Add coupon
    </Button>
  );
  return (
    <div className="grid gap-6">
      <PageHeader title="Coupons" description="Codes customers enter at checkout. A code works as soon as you save it; website banners update when you publish." actions={add} />
      <PublishCard {...publish} />
      {coupons.length ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Coupon</TableHead>
                <TableHead>Discount</TableHead>
                <TableHead>Who</TableHead>
                <TableHead className="text-right">Used</TableHead>
                <TableHead className="text-right">Given</TableHead>
                <TableHead>Ends</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {coupons.map((c) => (
                <TableRow key={c.id}>
                  <TableCell fill>
                    <Link href={`/coupons/${c.id}`} title={c.name} className="block truncate font-semibold hover:text-brand-text hover:underline">
                      {c.name}
                    </Link>
                    <p className="truncate font-mono text-xs text-muted-foreground">{c.code}</p>
                  </TableCell>
                  <TableCell className="num text-sm whitespace-nowrap">
                    {couponLabel(c)}
                    {c.minOrder && <p className="text-xs text-muted-foreground">from {formatRs(c.minOrder)}</p>}
                  </TableCell>
                  <TableCell>
                    <span className="flex gap-1 max-xl:flex-col max-xl:items-start">
                      <Badge variant={c.isPublic ? 'default' : 'outline'}>{c.isPublic ? 'On website' : 'Private'}</Badge>
                      {c.firstOrderOnly && <Badge variant="outline">First order</Badge>}
                    </span>
                  </TableCell>
                  <TableCell className="num text-right text-sm whitespace-nowrap">{c.maxUses ? `${c.uses} of ${c.maxUses}` : c.uses}</TableCell>
                  <TableCell className="num text-right text-sm whitespace-nowrap">{formatRs(c.given)}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">{c.endsAt ? formatShortDateTime(c.endsAt) : <span className="text-muted-foreground">No end</span>}</TableCell>
                  <TableCell>
                    <CouponStatusBadge status={c.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState title="No coupons yet" description="Add one and customers can use its code at checkout." action={add} />
      )}
    </div>
  );
}
