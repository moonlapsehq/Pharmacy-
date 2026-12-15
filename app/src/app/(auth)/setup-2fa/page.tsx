import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession, requireStaff } from '@/lib/dal';
import { SetupTwoFactor } from './setup-two-factor';

export const metadata: Metadata = { title: 'Set up your authenticator' };

export default async function SetupTwoFactorPage() {
  await requireStaff('dashboard.view', { allowWithout2fa: true });
  const s = await getSession();
  if ((s?.user as { twoFactorEnabled?: boolean } | undefined)?.twoFactorEnabled) redirect('/');
  return <SetupTwoFactor />;
}
