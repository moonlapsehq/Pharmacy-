'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/features/auth/auth-client';

export function AccountForms() {
  const [busy, setBusy] = useState<string | null>(null);

  async function changePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const newPassword = String(f.get('new'));
    if (newPassword !== String(f.get('confirm'))) return void toast.error('The two new passwords are different.');
    if (newPassword.length < 12) return void toast.error('Use at least 12 characters.');
    setBusy('pw');
    const { error } = await authClient.changePassword({ currentPassword: String(f.get('current')), newPassword, revokeOtherSessions: true });
    setBusy(null);
    if (error) return void toast.error(error.message ?? 'Could not change the password.');
    form.reset();
    toast.success('Password changed. Other devices were signed out.');
  }

  async function signOutOthers() {
    setBusy('others');
    const { error } = await authClient.revokeOtherSessions();
    setBusy(null);
    if (error) toast.error('Could not sign out other devices.');
    else toast.success('Signed out everywhere else.');
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Change password</CardTitle>
          <CardDescription>At least 12 characters. Other devices are signed out.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={changePassword} className="grid gap-3">
            <div className="grid gap-2">
              <Label htmlFor="current">Current password</Label>
              <Input id="current" name="current" type="password" autoComplete="current-password" required />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="new">New password</Label>
                <Input id="new" name="new" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="confirm">Type it again</Label>
                <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
              </div>
            </div>
            <Button type="submit" className="justify-self-start" disabled={busy === 'pw'}>
              {busy === 'pw' ? 'Saving…' : 'Change password'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Other devices</CardTitle>
          <CardDescription>Signed in on a shared or lost device? Sign it out from here.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={signOutOthers} disabled={busy === 'others'}>
            Sign out everywhere else
          </Button>
        </CardContent>
      </Card>
    </>
  );
}
