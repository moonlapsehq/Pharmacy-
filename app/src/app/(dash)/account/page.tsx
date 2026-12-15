import type { Metadata } from 'next';
import { requireStaff } from '@/lib/dal';
import { ROLE_LABEL } from '@/lib/roles';
import { AccountForms } from './account-forms';

export const metadata: Metadata = { title: 'My account' };

export default async function AccountPage() {
  const me = await requireStaff();
  return (
    <div className="grid max-w-2xl gap-6">
      <header>
        <h1 className="text-2xl font-semibold">My account</h1>
        <p className="text-sm text-slate-600">
          {me.name} · {me.email} · {ROLE_LABEL[me.role]}
        </p>
      </header>
      <AccountForms />
    </div>
  );
}
