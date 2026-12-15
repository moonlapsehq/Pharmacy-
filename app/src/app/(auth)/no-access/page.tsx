import type { Metadata } from 'next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SignOutButton } from '@/components/sign-out-button';

export const metadata: Metadata = { title: 'No access' };

export default function NoAccessPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="display text-[26px]">No dashboard access</CardTitle>
        <CardDescription>This account can&apos;t use the pharmacy dashboard. If you work at the pharmacy, ask the owner to check your access.</CardDescription>
      </CardHeader>
      <CardContent>
        <SignOutButton />
      </CardContent>
    </Card>
  );
}
