'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SwitchRow } from '@/components/ui/switch-row';
import { FLAG_LABEL } from '@/lib/catalog';
import { fieldCls } from '@/lib/ui';
import { saveProduct } from './actions';

type Category = { id: string; name: string; subcategories: { id: string; name: string }[] };
type Values = {
  sku: string;
  name: string;
  brand: string;
  categoryId: string;
  subcategoryId: string | null;
  pack: string;
  price: string;
  mrp: string;
  shortDesc: string;
  usage: string;
  storage: string;
  complianceNote: string;
  published: boolean;
  featured: boolean;
  bestseller: boolean;
  newArrival: boolean;
  specialOffer: boolean;
  rxRequired: boolean;
  discountEligible: boolean;
};

const EMPTY: Values = {
  sku: '', name: '', brand: '', categoryId: '', subcategoryId: null, pack: '', price: '', mrp: '',
  shortDesc: '', usage: '', storage: '', complianceNote: '',
  published: false, featured: false, bestseller: false, newArrival: false, specialOffer: false, rxRequired: false, discountEligible: true,
};

const FLAG_FIELDS = [
  ['published', FLAG_LABEL.published, 'Customers can see and order it'],
  ['rxRequired', FLAG_LABEL.rx_required, 'Customer must upload a prescription'],
  ['discountEligible', FLAG_LABEL.discount_eligible, 'Members get their discount on it'],
  ['specialOffer', FLAG_LABEL.special_offer, 'Shown in the offers section'],
  ['featured', FLAG_LABEL.featured, 'Shown on the home page'],
  ['bestseller', FLAG_LABEL.bestseller, 'Marked as a best seller'],
  ['newArrival', FLAG_LABEL.new_arrival, 'Marked as new'],
] as const;

const selectCls = `${fieldCls} h-10 w-full`;
const areaCls = `${fieldCls} w-full py-2.5`;

export function ProductForm({ id, initial, categories, disabled }: { id?: string; initial?: Values; categories: Category[]; disabled?: boolean }) {
  const [v, setV] = useState<Values>(initial ?? EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = <K extends keyof Values>(k: K, val: Values[K]) => setV((old) => ({ ...old, [k]: val }));
  const subs = categories.find((c) => c.id === v.categoryId)?.subcategories ?? [];

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await saveProduct(id ?? null, { ...v, price: v.price || null, mrp: v.mrp || null });
      if (!r.ok) return setError(r.error);
      toast.success(id ? 'Saved.' : 'Product added. Now add photos.');
      if (id) router.refresh();
      else router.push(`/products/${r.id}`);
    });
  }

  const field = (k: 'sku' | 'name' | 'brand' | 'pack', label: string, props: React.ComponentProps<'input'> = {}) => (
    <div className="grid gap-2">
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} value={v[k]} onChange={(e) => set(k, e.target.value)} disabled={disabled} {...props} />
    </div>
  );
  const area = (k: 'shortDesc' | 'usage' | 'storage' | 'complianceNote', label: string, max: number, rows = 2) => (
    <div className="grid gap-2">
      <Label htmlFor={k}>{label}</Label>
      <textarea id={k} rows={rows} maxLength={max} className={areaCls} value={v[k]} onChange={(e) => set(k, e.target.value)} disabled={disabled} />
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Details</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            {field('name', 'Product name *', { required: true, maxLength: 160 })}
            {field('sku', 'SKU (product code) *', { required: true, maxLength: 40, pattern: '[A-Za-z0-9._\\-]{1,40}' })}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {field('brand', 'Brand', { maxLength: 80 })}
            {field('pack', 'Pack size', { maxLength: 80, placeholder: 'e.g. 10 tablets' })}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="categoryId">Category *</Label>
              <select id="categoryId" required className={selectCls} value={v.categoryId} disabled={disabled} onChange={(e) => setV((o) => ({ ...o, categoryId: e.target.value, subcategoryId: null }))}>
                <option value="" disabled>
                  Choose…
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="subcategoryId">Subcategory</Label>
              <select id="subcategoryId" className={selectCls} value={v.subcategoryId ?? ''} disabled={disabled || !subs.length} onChange={(e) => set('subcategoryId', e.target.value || null)}>
                <option value="">None</option>
                {subs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Price</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="price">Selling price (Rs)</Label>
            <Input id="price" inputMode="decimal" value={v.price} onChange={(e) => set('price', e.target.value)} disabled={disabled} />
            <p className="text-xs text-muted-foreground">Leave empty to show &quot;Ask the price on WhatsApp&quot;.</p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="mrp">MRP (Rs)</Label>
            <Input id="mrp" inputMode="decimal" value={v.mrp} onChange={(e) => set('mrp', e.target.value)} disabled={disabled} />
            <p className="text-xs text-muted-foreground">Only if higher than the selling price; shown crossed out.</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">On the website</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {FLAG_FIELDS.map(([k, label, hint]) => (
            <SwitchRow key={k} label={label} hint={hint} checked={v[k]} onChange={(c) => set(k, c)} disabled={disabled} />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Description</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {area('shortDesc', 'Short description', 300)}
          {area('usage', 'How to use', 1000, 3)}
          {area('storage', 'Storage', 500)}
          {area('complianceNote', 'Note (e.g. prescription rules)', 500)}
        </CardContent>
      </Card>

      {error && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {error}
        </p>
      )}
      {!disabled && (
        <Button type="submit" className="justify-self-start" disabled={pending}>
          {pending ? 'Saving…' : id ? 'Save changes' : 'Add product'}
        </Button>
      )}
    </form>
  );
}
