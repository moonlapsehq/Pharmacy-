import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { requireStaff } from '@/features/auth/dal';
import { CouponForm } from '@/features/coupons/components/coupon-form';

export const metadata: Metadata = { title: 'Add coupon' };

export default async function NewCouponPage() {
  await requireStaff('coupons.manage');
  return (
    <div className="grid gap-6">
      <PageHeader title="Add coupon" back={{ href: '/coupons', label: 'Coupons' }} />
      <CouponForm />
    </div>
  );
}
