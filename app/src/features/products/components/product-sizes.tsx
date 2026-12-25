'use client';
// The product form's Sizes card: a switch, then one row per size (name + optional own price).
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SwitchRow } from '@/components/ui/switch-row';
import { MAX_SIZES, type ProductFormValues } from '../schema';

type Size = ProductFormValues['sizes'][number];
const QUICK = ['S', 'M', 'L', 'XL'];

export function ProductSizes({ on, onToggle, sizes, onChange, price, readOnly }: { on: boolean; onToggle: (on: boolean) => void; sizes: Size[]; onChange: (s: Size[]) => void; price: string; readOnly?: boolean }) {
  const edit = (i: number, patch: Partial<Size>) => onChange(sizes.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const quickLeft = QUICK.filter((q) => !sizes.some((s) => s.label.trim().toLowerCase() === q.toLowerCase()));
  const full = sizes.length >= MAX_SIZES;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Sizes</CardTitle>
        <CardDescription>For products sold in sizes, like a knee brace (S, M, L) or a bottle (100 ml, 200 ml). Customers must pick one before Add to Cart.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <SwitchRow
          label="This product comes in sizes"
          hint={on ? 'Customers choose a size on the product page.' : 'Off: sold as one item, like today.'}
          checked={on}
          onChange={(c) => {
            onToggle(c);
            if (c && !sizes.length) onChange([{ label: '', price: '' }]);
          }}
          disabled={readOnly}
        />
        {on && (
          <>
            <div className="grid gap-2">
              <div className="grid grid-cols-[minmax(0,1fr)_8.5rem_2.25rem] gap-2 text-xs font-medium text-muted-foreground">
                <span aria-hidden>Size name</span>
                <span aria-hidden>Own price (Rs)</span>
              </div>
              {sizes.map((s, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_8.5rem_2.25rem] items-center gap-2">
                  <Input aria-label={`Size ${i + 1} name`} value={s.label} maxLength={40} placeholder="e.g. M or 100 ml" onChange={(e) => edit(i, { label: e.target.value })} disabled={readOnly} />
                  <Input aria-label={`Size ${i + 1} price`} inputMode="decimal" value={s.price} placeholder={price ? price : 'Ask'} onChange={(e) => edit(i, { price: e.target.value })} disabled={readOnly} />
                  <Button type="button" size="icon" variant="ghost" className="text-red-600" aria-label={`Remove size ${s.label || i + 1}`} onClick={() => onChange(sizes.filter((_, j) => j !== i))} disabled={readOnly}>
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                Leave a size&apos;s price empty to use the selling price{price ? ` (Rs ${price})` : ' (empty: "Ask the price on WhatsApp")'}.
              </p>
            </div>
            {!readOnly && (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" disabled={full} onClick={() => onChange([...sizes, { label: '', price: '' }])}>
                  <Plus /> Add size
                </Button>
                {quickLeft.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={sizes.length + quickLeft.length > MAX_SIZES}
                    onClick={() => onChange([...sizes.filter((s) => s.label.trim() || s.price.trim()), ...quickLeft.map((label) => ({ label, price: '' }))])}
                  >
                    <Plus /> Add {quickLeft.join(', ')}
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
