import type { Metadata } from 'next';
import { requireStaff } from '@/lib/dal';
import { listStaff } from '@/lib/staff-queries';
import { StaffManager } from './staff-manager';

export const metadata: Metadata = { title: 'Staff' };

export default async function StaffPage() {
  const me = await requireStaff('staff.manage');
  const staff = await listStaff();
  return (
    <div className="grid max-w-5xl gap-6">
      <header>
        <h1 className="text-2xl font-semibold">Staff</h1>
        <p className="text-sm text-slate-600">
          Add people who work at the pharmacy. Each one gets a one-time link to set their password, then sets up an authenticator app.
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
          twoFactor: s.twoFactorEnabled,
          hasPassword: s.hasPassword,
          pendingInvite: s.pendingInvite,
          lastSignIn: s.lastSignIn?.toISOString() ?? null,
        }))}
      />
    </div>
  );
}
