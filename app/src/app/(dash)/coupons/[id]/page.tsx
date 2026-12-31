import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { requireStaff } from '@/features/auth/dal';
import { CouponForm } from '@/features/coupons/components/coupon-form';
import { CouponStatusBadge } from '@/features/coupons/components/coupon-status-badge';
import { couponOr404 } from '@/features/coupons/queries';
import { plural, utcToNepal } from '@/lib/format';

export const metadata: Metadata = { title: 'Coupon' };

export default async function CouponPage({ params }: PageProps<'/coupons/[id]'>) {
  await requireStaff('coupons.manage');
  const c = await couponOr404((await params).id);
  const s = (n: number | null) => (n === null ? '' : String(n));
  return (
    <div className="grid gap-6">
      <PageHeader title={c.name} back={{ href: '/coupons', label: 'Coupons' }} badges={<CouponStatusBadge status={c.status} />} description={`${c.code} · used ${plural(c.uses, 'time')}`} />
      <CouponForm
        key={c.updatedAt.toISOString()}
        id={c.id}
        uses={c.uses}
        initial={{
          name: c.name,
          code: c.code,
          kind: c.kind,
          value: String(c.value),
          maxDiscount: s(c.maxDiscount),
          minOrder: s(c.minOrder),
          isPublic: c.isPublic,
          firstOrderOnly: c.firstOrderOnly,
          active: c.active,
          startsAt: c.startsAt ? utcToNepal(c.startsAt) : '',
          endsAt: c.endsAt ? utcToNepal(c.endsAt) : '',
          maxUses: s(c.maxUses),
        }}
      />
    </div>
  );
}
