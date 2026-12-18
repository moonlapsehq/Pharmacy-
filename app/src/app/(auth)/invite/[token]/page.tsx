import type { Metadata } from 'next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { findValidInvite } from '@/features/staff/invites';
import { ROLE_LABEL, type StaffRole } from '@/features/auth/roles';
import { SetPasswordForm } from './set-password-form';

export const metadata: Metadata = { title: 'Set your password', referrer: 'no-referrer' };

export default async function InvitePage({ params }: PageProps<'/invite/[token]'>) {
  const { token } = await params;
  const invite = await findValidInvite(token);
  if (!invite) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="display text-[26px]">This link doesn&apos;t work</CardTitle>
          <CardDescription>It was already used, has expired (links last 48 hours), or was replaced by a newer one. Ask the owner for a new link.</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="display text-[26px]">Welcome, {invite.name}</CardTitle>
        <CardDescription>
          Set a password for {invite.email} ({ROLE_LABEL[invite.role as StaffRole]}). Use at least 12 characters; a short sentence is easy to remember.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SetPasswordForm token={token} email={invite.email} />
      </CardContent>
    </Card>
  );
}
