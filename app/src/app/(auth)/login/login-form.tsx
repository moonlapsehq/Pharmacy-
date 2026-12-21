'use client';
import { useRef, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient, reloadAt } from '@/features/auth/auth-client';

export function LoginForm({ note }: { note?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false); // a double press of Enter or the button signs in once

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setError(null);
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const result = await authClient.signIn
      .email({ email: String(form.get('email')).trim().toLowerCase(), password: String(form.get('password')) })
      .catch(() => ({ data: null, error: { status: 0, code: 'NETWORK' } }));
    const { data, error } = result;
    if (error) {
      sending.current = false;
      setBusy(false);
      setError(
        error.status === 429
          ? 'Too many attempts. Wait a few minutes and try again.'
          : error.code === 'INVALID_ORIGIN'
            ? 'This address can\'t be used to sign in. Open the dashboard from its main link and try again.'
            : error.status === 401 || error.status === 403
              ? 'Wrong email or password, or this account is deactivated.'
              : error.code === 'NETWORK'
                ? 'No connection. Check your internet and try again.'
                : 'Could not sign in right now. Try again in a minute.'
      );
      return;
    }
    if (data) reloadAt('/');
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="display text-[26px]">Sign in</CardTitle>
        <CardDescription>For pharmacy staff only.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-4">
          {note && (
            <Alert>
              <AlertDescription>{note}</AlertDescription>
            </Alert>
          )}
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
          {error && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button type="submit" pending={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
          <p className="text-sm text-muted-foreground">Forgot your password? Ask the owner for a new access link.</p>
        </form>
      </CardContent>
    </Card>
  );
}
