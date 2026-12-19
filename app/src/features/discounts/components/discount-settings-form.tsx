'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SwitchRow } from '@/components/ui/switch-row';
import { useAction } from '@/hooks/use-action';
import { saveDiscountSettings } from '../actions';

/** The standard member discount, and whether prescription medicines get it. */
export function DiscountSettingsForm({ standardPct, onRx }: { standardPct: number; onRx: boolean }) {
  const [pct, setPct] = useState(String(standardPct));
  const [rx, setRx] = useState(onRx);
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useAction();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Standard member discount</CardTitle>
        <CardDescription>What signed-in members get off every product, unless its category or the product sets its own rate.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            run(() => saveDiscountSettings({ standardPct: pct, onRx: rx }), { success: 'Member discount saved. The website changes at the next Publish changes.', onError: setError });
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="standardPct">Discount for members</Label>
            <span className="flex items-center gap-2">
              <Input id="standardPct" inputMode="decimal" className="w-28" value={pct} onChange={(e) => setPct(e.target.value)} required />
              <span className="text-sm text-muted-foreground">% off the selling price (0 turns it off)</span>
            </span>
          </div>
          <SwitchRow label="Prescription medicines get it too" hint='Off: no member discount on products marked "Needs prescription", unless a product sets its own rate' checked={rx} onChange={setRx} />
          {error && (
            <p role="alert" className="text-sm font-medium text-red-600">
              {error}
            </p>
          )}
          <Button type="submit" className="justify-self-start" disabled={pending}>
            {pending ? 'Saving…' : 'Save'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
