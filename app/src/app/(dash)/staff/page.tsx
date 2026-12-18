import type { Metadata } from 'next';
import { requireStaff } from '@/features/auth/dal';
import { StaffManager } from '@/features/staff/components/staff-manager';
import { listStaff, staffStatus } from '@/features/staff/queries';

export const metadata: Metadata = { title: 'Staff' };

export default async function StaffPage() {
  const me = await requireStaff('staff.manage');
  const staff = await listStaff();
  return (
    <StaffManager
      meId={me.id}
      staff={staff.map((s) => ({ id: s.id, name: s.name, email: s.email, role: s.role, status: staffStatus(s), lastSignIn: s.lastSignIn?.toISOString() ?? null }))}
    />
  );
}
