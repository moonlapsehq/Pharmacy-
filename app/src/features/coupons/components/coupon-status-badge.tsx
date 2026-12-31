import { Badge } from '@/components/ui/badge';
import type { CouponStatus } from '../coupons';

const STATUS = {
  on: ['in', 'On'],
  scheduled: ['default', 'Scheduled'],
  ended: ['secondary', 'Expired'],
  gone: ['due', 'Used up'],
  off: ['secondary', 'Off'],
} as const;

export function CouponStatusBadge({ status }: { status: CouponStatus }) {
  const [variant, label] = STATUS[status];
  return <Badge variant={variant}>{label}</Badge>;
}
