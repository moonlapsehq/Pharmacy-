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
        <h1 className="display text-[26px] sm:text-[30px]">My account</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {me.name} · {me.email} · {ROLE_LABEL[me.role]}
        </p>
      </header>
      <AccountForms />
    </div>
  );
}
