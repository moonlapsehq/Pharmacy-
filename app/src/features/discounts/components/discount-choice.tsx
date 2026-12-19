'use client';
import { Input } from '@/components/ui/input';

export type DiscountMode = 'standard' | 'custom' | 'none';

/**
 * "Member discount" for one product or category: follow the rate above it, set its own %, or (products
 * only) give no member discount. `inherited` describes what "standard" means here, e.g. "10%, the standard rate".
 */
export function DiscountChoice({
  name,
  mode,
  pct,
  inherited,
  allowNone,
  disabled,
  onChange,
}: {
  name: string;
  mode: DiscountMode;
  pct: string;
  inherited: string;
  allowNone?: boolean;
  disabled?: boolean;
  onChange: (mode: DiscountMode, pct: string) => void;
}) {
  const options: [DiscountMode, string, string][] = [
    ['standard', 'Standard', inherited],
    ['custom', 'Its own %', 'Higher or lower than the standard'],
    ...(allowNone ? ([['none', 'No member discount', 'Members pay the normal price']] as [DiscountMode, string, string][]) : []),
  ];
  return (
    <fieldset className="grid gap-2" disabled={disabled}>
      <legend className="sr-only">Member discount</legend>
      {options.map(([value, label, hint]) => (
        <label key={value} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-brand-surface">
          <input type="radio" name={name} value={value} checked={mode === value} onChange={() => onChange(value, value === 'custom' ? pct : '')} className="mt-0.5 size-4 accent-primary" />
          <span className="grid gap-0.5 text-sm">
            <span className="font-medium">{label}</span>
            <span className="text-xs text-muted-foreground">{hint}</span>
          </span>
        </label>
      ))}
      {mode === 'custom' && (
        <label className="flex items-center gap-2 text-sm">
          <span className="sr-only">Member discount percent</span>
          <Input id={`${name}-pct`} aria-label="Member discount percent" inputMode="decimal" className="w-28" value={pct} placeholder="e.g. 12" onChange={(e) => onChange('custom', e.target.value)} />
          <span className="text-muted-foreground">% off for members</span>
        </label>
      )}
    </fieldset>
  );
}
