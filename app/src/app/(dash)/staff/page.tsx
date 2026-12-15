import type { Metadata } from 'next';
import { requireStaff } from '@/lib/dal';
import { listStaff } from '@/lib/staff-queries';
import { StaffManager } from './staff-manager';

export const metadata: Metadata = { title: 'Staff' };

export default async function StaffPage() {
  const me = await requireStaff('staff.manage');
  const staff = await listStaff();
  return (
    <div className="grid gap-6">
      <header>
        <h1 className="display text-[26px] sm:text-[30px]">Staff</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Add people who work at the pharmacy. Each one gets a one-time link to set their password.
        </p>
      </header>
      <StaffManager
        meId={me.id}
        staff={staff.map((s) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          role: s.role,
          active: !s.banned,
          hasPassword: s.hasPassword,
          pendingInvite: s.pendingInvite,
          lastSignIn: s.lastSignIn?.toISOString() ?? null,
        }))}
      />
    </div>
  );
}
