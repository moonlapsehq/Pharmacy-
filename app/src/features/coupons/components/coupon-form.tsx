'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SwitchRow } from '@/components/ui/switch-row';
import { useAction } from '@/hooks/use-action';
import { nepalToUtc } from '@/lib/format';
import { cn } from '@/lib/utils';
import { deleteCoupon, saveCoupon } from '../actions';
import { CouponInput, EMPTY_COUPON, couponConditions, couponLabel, normalizeCode, type CouponFormValues } from '../coupons';

/** Two or more choices as cards, real radio buttons underneath. */
function Choice<T extends string | boolean>({ legend, name, value, options, onChange }: { legend: string; name: string; value: T; options: { value: T; label: string; hint: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label
            key={String(o.value)}
            className={cn(
              'flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-3 transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary',
              value === o.value ? 'border-primary bg-brand-surface' : 'border-border bg-card hover:border-border-strong'
            )}
          >
            <input type="radio" name={name} className="mt-0.5 size-4 shrink-0 accent-primary" checked={value === o.value} onChange={() => onChange(o.value)} />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{o.label}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{o.hint}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Add (no id) or change a coupon. */
export function CouponForm({ id, initial = EMPTY_COUPON, uses = 0 }: { id?: string; initial?: CouponFormValues; uses?: number }) {
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const { pending, run } = useAction();
  const router = useRouter();
  const set = <K extends keyof CouponFormValues>(k: K, val: CouponFormValues[K]) => {
    setError(null);
    setV((old) => ({ ...old, [k]: val }));
  };

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = CouponInput.safeParse(v);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Check the form.');
    run(() => saveCoupon(id ?? null, v), {
      success: v.isPublic || initial.isPublic ? 'Coupon saved. Publish changes to update the website banner.' : 'Coupon saved. The code works now.',
      onError: setError,
      onSuccess: () => router.push('/coupons'),
    });
  }

  const text = (k: 'maxDiscount' | 'minOrder' | 'maxUses' | 'value', label: string, hint: string, placeholder = '') => (
    <div className="grid content-start gap-2">
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} inputMode="numeric" value={v[k]} placeholder={placeholder} aria-describedby={`${k}-hint`} onChange={(e) => set(k, e.target.value)} />
      <p id={`${k}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
    </div>
  );
  const date = (k: 'startsAt' | 'endsAt', label: string, hint: string) => (
    <div className="grid content-start gap-2">
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} type="datetime-local" value={v[k]} aria-describedby={`${k}-hint`} onChange={(e) => set(k, e.target.value)} />
      <p id={`${k}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Coupon</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="grid content-start gap-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" value={v.name} maxLength={60} placeholder="e.g. Welcome offer" onChange={(e) => set('name', e.target.value)} />
              <p className="text-xs text-muted-foreground">Customers see this name when the coupon is shown.</p>
            </div>
            <div className="grid content-start gap-2">
              <Label htmlFor="code">Code</Label>
              <Input id="code" value={v.code} maxLength={20} autoComplete="off" spellCheck={false} placeholder="e.g. WELCOME10" className="font-mono uppercase placeholder:normal-case" onChange={(e) => set('code', normalizeCode(e.target.value))} />
              <p className="text-xs text-muted-foreground">Letters and numbers. Customers can type it in small letters too.</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Discount</CardTitle>
            <CardDescription>Comes off after the member discount. Prescription medicines and products without a member discount are not included.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Choice
              legend="Type"
              name="kind"
              value={v.kind}
              onChange={(k) => set('kind', k)}
              options={[
                { value: 'percent', label: 'Percentage', hint: 'e.g. 10% off the order' },
                { value: 'amount', label: 'Money', hint: 'e.g. Rs 100 off the order' },
              ]}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              {v.kind === 'percent' ? text('value', 'Discount (%)', 'From 1 to 100.', '10') : text('value', 'Discount (Rs)', 'Never more than the order itself.', '100')}
              {v.kind === 'percent' && text('maxDiscount', 'Most it can take off (Rs)', 'Leave empty for no limit.')}
              {text('minOrder', 'Minimum order (Rs)', 'Leave empty for any order.')}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Who gets it</CardTitle>
            <CardDescription>Customers sign in to use a coupon, and each one can use it once.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            <Choice
              legend="Show it on the website?"
              name="isPublic"
              value={v.isPublic}
              onChange={(b) => set('isPublic', b)}
              options={[
                { value: true, label: 'Yes, show to everyone', hint: 'A banner on the home page, and offered at checkout' },
                { value: false, label: 'No, private code', hint: 'Shown nowhere. Only people you give the code to can use it' },
              ]}
            />
            <Choice
              legend="Who can use it?"
              name="firstOrderOnly"
              value={v.firstOrderOnly}
              onChange={(b) => set('firstOrderOnly', b)}
              options={[
                { value: false, label: 'All customers', hint: 'Once each' },
                { value: true, label: 'First-time customers only', hint: 'Only on their first order' },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Limits</CardTitle>
            <CardDescription>All optional. Times are Nepal time.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {date('startsAt', 'Starts', 'Empty: works right away.')}
            {date('endsAt', 'Ends', 'Empty: until you switch it off.')}
            {text('maxUses', 'Total number of uses', 'Empty: no limit. 50 means the first 50 customers.')}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 xl:sticky xl:top-20">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">On the website</CardTitle>
          </CardHeader>
          <CardContent>
            <Preview v={v} />
          </CardContent>
        </Card>
        <div className="grid gap-3 rounded-xl border border-border bg-card p-4">
          <SwitchRow label="Coupon is on" hint="Off stops the code at once, everywhere." checked={v.active} onChange={(b) => set('active', b)} />
          {error && (
            <p role="alert" className="text-sm font-medium text-out">
              {error}
            </p>
          )}
          <Button type="submit" pending={pending}>
            {pending ? 'Saving…' : id ? 'Save changes' : 'Add coupon'}
          </Button>
          {id && uses === 0 && (
            <Button type="button" variant="outline" disabled={pending} onClick={() => setConfirming(true)}>
              Delete coupon
            </Button>
          )}
          {id && uses > 0 && <p className="text-xs text-muted-foreground">Already used, so it can be switched off but not deleted. Changes don&apos;t affect orders already placed.</p>}
        </div>
      </div>
      {id && (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={`Delete ${v.code || 'this coupon'}?`}
          description="Nobody has used it yet. The code stops working right away."
          confirmLabel="Delete"
          destructive
          pending={pending}
          onConfirm={() =>
            run(() => deleteCoupon(id), {
              success: 'Coupon deleted.',
              onError: (m) => {
                setConfirming(false);
                setError(m);
              },
              onSuccess: () => router.push('/coupons'),
            })
          }
        />
      )}
    </form>
  );
}

/** The website's banner for this coupon, as customers will read it. */
function Preview({ v }: { v: CouponFormValues }) {
  if (!v.isPublic) return <p className="text-sm text-muted-foreground">Private: nothing is shown on the website. Customers type the code in the cart or at checkout.</p>;
  const n = (s: string) => (Number.isInteger(Number(s)) && Number(s) > 0 ? Number(s) : null);
  const end = v.endsAt ? nepalToUtc(v.endsAt) : null;
  const small = couponConditions({
    kind: v.kind,
    value: n(v.value) ?? 0,
    maxDiscount: v.kind === 'percent' ? n(v.maxDiscount) : null,
    minOrder: n(v.minOrder),
    firstOrderOnly: v.firstOrderOnly,
    endsAt: end && !Number.isNaN(end.getTime()) ? end : null,
  });
  return (
    <div className="grid gap-3 rounded-xl border border-border bg-brand-surface p-4">
      <div>
        <p className="text-xs font-semibold text-brand-text">{v.firstOrderOnly ? 'New here? Welcome' : 'Coupon available'}</p>
        <p className="mt-0.5 text-lg font-bold break-words">{n(v.value) ? couponLabel({ kind: v.kind, value: n(v.value)! }) : 'Your discount'}{v.firstOrderOnly ? ' your first order' : ''}</p>
        <p className="text-sm break-words text-ink-2">{v.name || 'Coupon name'}</p>
      </div>
      <p className="w-fit rounded-lg border border-dashed border-primary bg-card px-3 py-1.5 font-mono text-sm font-bold break-all text-brand-text">{v.code || 'CODE'}</p>
      <p className="text-xs text-muted-foreground">{small.join(' · ')}</p>
      <p className="text-xs text-muted-foreground">{v.firstOrderOnly ? 'Large welcome banner on the home page.' : 'Coupon strip on the home page.'} Shows after Publish changes.</p>
    </div>
  );
}
