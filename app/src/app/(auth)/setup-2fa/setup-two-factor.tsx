'use client';
import QRCode from 'qrcode';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';

type Setup = { qr: string; secret: string; backupCodes: string[] };

export function SetupTwoFactor() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function start(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const password = String(new FormData(e.currentTarget).get('password'));
    const { data, error } = await authClient.twoFactor.enable({ password });
    setBusy(false);
    if (error || !data) return setError('Wrong password. Try again.');
    if (data.method !== 'totp') return setError('Authenticator setup is not available. Contact Moonlapse.');
    const secret = new URL(data.totpURI).searchParams.get('secret') ?? '';
    setSetup({ qr: await QRCode.toDataURL(data.totpURI, { margin: 1, width: 220 }), secret, backupCodes: data.backupCodes });
  }

  async function confirm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const code = String(new FormData(e.currentTarget).get('code')).replace(/\s/g, '');
    const { error } = await authClient.twoFactor.verifyTotp({ code });
    if (error) {
      setBusy(false);
      return setError('That code did not match. Check the time on your phone and try the newest code.');
    }
    window.location.href = '/';
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Set up your authenticator app</CardTitle>
        <CardDescription>
          Every staff sign-in needs a code from an authenticator app (Google Authenticator, Microsoft Authenticator or similar). This keeps the dashboard safe even if a password leaks.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {!setup ? (
          <form onSubmit={start} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="password">Your password</Label>
              <Input id="password" name="password" type="password" autoComplete="current-password" required autoFocus />
            </div>
            {error && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? 'Preparing…' : 'Continue'}
            </Button>
          </form>
        ) : (
          <>
            <ol className="grid list-decimal gap-1 pl-5 text-sm text-slate-700">
              <li>In the authenticator app, tap + and scan this code.</li>
              <li>Save the backup codes somewhere safe (not on the same phone).</li>
              <li>Type the 6-digit code the app shows.</li>
            </ol>
            {/* eslint-disable-next-line @next/next/no-img-element -- data URL made in the browser */}
            <img src={setup.qr} alt="QR code for your authenticator app" width={220} height={220} className="justify-self-center rounded border bg-white" />
            <p className="text-center text-xs text-slate-500">
              Can&apos;t scan? Enter this key: <code className="break-all font-mono text-slate-800">{setup.secret}</code>
            </p>
            <div className="rounded-md border bg-white p-3">
              <p className="mb-2 text-sm font-medium">Backup codes (each works once)</p>
              <ul className="grid grid-cols-2 gap-1 font-mono text-sm">
                {setup.backupCodes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => navigator.clipboard.writeText(setup.backupCodes.join('\n'))}>
                Copy codes
              </Button>
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 size-4" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
              I saved my backup codes.
            </label>
            <form onSubmit={confirm} className="grid gap-3">
              <div className="grid gap-2">
                <Label htmlFor="code">6-digit code</Label>
                <Input id="code" name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} />
              </div>
              {error && (
                <Alert variant="destructive" role="alert">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <Button type="submit" disabled={busy || !saved}>
                {busy ? 'Checking…' : 'Turn on and continue'}
              </Button>
            </form>
          </>
        )}
      </CardContent>
    </Card>
  );
}
