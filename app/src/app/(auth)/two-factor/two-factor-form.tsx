'use client';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';

export function TwoFactorForm() {
  const [useBackup, setUseBackup] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const code = String(new FormData(e.currentTarget).get('code')).replace(/\s/g, '');
    const { error } = useBackup
      ? await authClient.twoFactor.verifyBackupCode({ code })
      : await authClient.twoFactor.verifyTotp({ code });
    if (error) {
      setBusy(false);
      setError(error.status === 429 ? 'Too many attempts. Wait a minute and try again.' : 'That code did not work. Check it and try again, or sign in again.');
      return;
    }
    window.location.href = '/';
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{useBackup ? 'Backup code' : 'Authenticator code'}</CardTitle>
        <CardDescription>
          {useBackup ? 'Enter one of the backup codes you saved. Each works once.' : 'Open your authenticator app and enter the 6-digit code for Jaimini Pharmacy.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="code">{useBackup ? 'Backup code' : '6-digit code'}</Label>
            <Input
              key={String(useBackup)}
              id="code"
              name="code"
              required
              autoFocus
              autoComplete="one-time-code"
              inputMode={useBackup ? 'text' : 'numeric'}
              pattern={useBackup ? undefined : '[0-9 ]{6,7}'}
              maxLength={useBackup ? 32 : 7}
            />
          </div>
          {error && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? 'Checking…' : 'Continue'}
          </Button>
          <Button type="button" variant="link" className="justify-self-start px-0" onClick={() => setUseBackup(!useBackup)}>
            {useBackup ? 'Use the authenticator app instead' : 'Lost your phone? Use a backup code'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
