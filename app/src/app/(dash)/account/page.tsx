import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { AccountForms } from '@/features/account/components/account-forms';
import { requireStaff } from '@/features/auth/dal';
import { ROLE_LABEL } from '@/features/auth/roles';

export const metadata: Metadata = { title: 'My account' };

export default async function AccountPage() {
  const me = await requireStaff();
  return (
    <div className="grid max-w-2xl gap-6">
      <PageHeader title="My account" description={`${me.name} · ${me.email} · ${ROLE_LABEL[me.role]}`} />
      <AccountForms />
    </div>
  );
}
