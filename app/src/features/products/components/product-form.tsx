'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SwitchRow } from '@/components/ui/switch-row';
import type { CategoryOption } from '@/features/categories/queries';
import { useAction } from '@/hooks/use-action';
import { fieldCls } from '@/lib/ui';
import { DiscountChoice, type DiscountMode } from '@/features/discounts/components/discount-choice';
import { memberDiscountPct, type DiscountRules } from '@/features/discounts/rules';
import { saveProduct } from '../actions';
import { ProductSizes } from './product-sizes';
import { RichTextBox } from './rich-text-box';
import { EMPTY_PRODUCT, FLAG_LABEL, sizeFromForm, type ProductFormValues } from '../schema';

const FLAG_FIELDS = [
  ['published', FLAG_LABEL.published, 'Customers can see and order it'],
  ['outOfStock', FLAG_LABEL.out_of_stock, 'Still shown, but customers cannot order it'],
  ['rxRequired', FLAG_LABEL.rx_required, 'Customer must upload a prescription'],
  ['specialOffer', FLAG_LABEL.special_offer, 'Shown in the offers section'],
  ['featured', FLAG_LABEL.featured, 'Shown on the home page'],
  ['bestseller', FLAG_LABEL.bestseller, 'Marked as a best seller'],
  ['newArrival', FLAG_LABEL.new_arrival, 'Marked as new'],
] as const;

const selectCls = `${fieldCls} h-10 w-full`;
const areaCls = `${fieldCls} w-full py-2.5`;

/** Add (no id) or edit a product. Archived products open read-only. */
export function ProductForm({ id, initial, categories, rules, readOnly }: { id?: string; initial?: ProductFormValues; categories: CategoryOption[]; rules: DiscountRules; readOnly?: boolean }) {
  const [v, setV] = useState<ProductFormValues>(initial ?? EMPTY_PRODUCT);
  const [mode, setMode] = useState<DiscountMode>(!v.discountEligible ? 'none' : v.memberDiscountPct !== '' ? 'custom' : 'standard');
  const [hasSizes, setHasSizes] = useState(v.sizes.length > 0);
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useAction();
  const router = useRouter();
  const set = <K extends keyof ProductFormValues>(k: K, val: ProductFormValues[K]) => setV((old) => ({ ...old, [k]: val }));
  const category = categories.find((c) => c.id === v.categoryId);
  const subs = category?.subcategories ?? [];
  const categoryPct = category?.memberDiscountPct ?? null;
  // What members get with "Standard": the category's rate if it has one, else the standard rate.
  const inheritedPct = memberDiscountPct({ discountEligible: true, memberDiscountPct: null, rxRequired: v.rxRequired }, categoryPct, rules);
  const inherited =
    v.rxRequired && !rules.onRx
      ? 'None: prescription medicines get no member discount (change it in Member discount)'
      : `${inheritedPct}% off, ${categoryPct !== null ? `the ${category!.name} rate` : 'the standard rate'}`;

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === 'custom' && v.memberDiscountPct.trim() === '') return setError('Enter the member discount %, or choose Standard.');
    const discount = { discountEligible: mode !== 'none', memberDiscountPct: mode === 'custom' ? v.memberDiscountPct : '' };
    const sizes = hasSizes ? v.sizes.map(sizeFromForm) : [];
    if (hasSizes && !sizes.length) return setError('Add at least one size, or switch Sizes off.');
    run(() => saveProduct(id ?? null, { ...v, ...discount, price: v.price || null, mrp: v.mrp || null, sizes }), {
      success: id ? 'Saved.' : 'Product added. Now add photos.',
      onError: setError,
      refresh: !!id,
      onSuccess: (r) => !id && router.push(`/products/${r.id}/photos`),
    });
  }

  const field = (k: 'sku' | 'name' | 'brand' | 'pack', label: string, props: React.ComponentProps<'input'> = {}) => (
    <div className="grid gap-2">
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} value={v[k]} onChange={(e) => set(k, e.target.value)} disabled={readOnly} {...props} />
    </div>
  );
  // Description and Highlights: bold, italic, lists and links, no visible limit (the server has a safety cap).
  // Photos only in the Description, once the product exists; Highlights start as a dot list.
  const rich = (k: 'shortDesc' | 'usage', label: string, minRows: number) => (
    <div className="grid gap-2">
      <Label id={`${k}-label`}>{label}</Label>
      <RichTextBox labelId={`${k}-label`} value={v[k]} onChange={(t) => set(k, t)} disabled={readOnly} minRows={minRows} photos={k === 'shortDesc' ? (id ?? null) : undefined} startWithList={k === 'usage'} />
    </div>
  );
  const area = (k: 'storage' | 'complianceNote', label: string, max: number, rows = 2) => (
    <div className="grid gap-2">
      <Label htmlFor={k}>{label}</Label>
      <textarea id={k} rows={rows} maxLength={max} className={`${areaCls} resize-y [field-sizing:content] min-h-[4.5rem]`} value={v[k]} onChange={(e) => set(k, e.target.value)} disabled={readOnly} />
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid gap-5">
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
                <select id="categoryId" required className={selectCls} value={v.categoryId} disabled={readOnly} onChange={(e) => setV((o) => ({ ...o, categoryId: e.target.value, subcategoryId: null }))}>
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
                <select id="subcategoryId" className={selectCls} value={v.subcategoryId ?? ''} disabled={readOnly || !subs.length} onChange={(e) => set('subcategoryId', e.target.value || null)}>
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
              <Input id="price" inputMode="decimal" value={v.price} onChange={(e) => set('price', e.target.value)} disabled={readOnly} />
              <p className="text-xs text-muted-foreground">Leave empty to show &quot;Ask the price on WhatsApp&quot;.</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="mrp">MRP (Rs)</Label>
              <Input id="mrp" inputMode="decimal" value={v.mrp} onChange={(e) => set('mrp', e.target.value)} disabled={readOnly} />
              <p className="text-xs text-muted-foreground">Only if higher than the selling price; shown crossed out.</p>
            </div>
          </CardContent>
        </Card>

        <ProductSizes on={hasSizes} onToggle={setHasSizes} sizes={v.sizes} onChange={(s) => set('sizes', s)} price={v.price} readOnly={readOnly} />

        {/* overflow-visible: the text toolbars stay on screen (sticky) while a long description scrolls. */}
        <Card className="overflow-visible">
          <CardHeader>
            <CardTitle className="text-base">Description</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {rich('shortDesc', 'Description', 6)}
            {rich('usage', 'Highlights', 4)}
            {area('storage', 'Storage', 500)}
            {area('complianceNote', 'Note (e.g. prescription rules)', 500)}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 lg:sticky lg:top-20">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">On the website</CardTitle>
            {!id && <CardDescription>New products stay hidden until &quot;Show on website&quot; is on.</CardDescription>}
          </CardHeader>
          <CardContent className="grid gap-2">
            {FLAG_FIELDS.map(([k, label, hint]) => (
              <SwitchRow key={k} label={label} hint={hint} checked={v[k]} onChange={(c) => set(k, c)} disabled={readOnly} />
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Member discount</CardTitle>
            <CardDescription>Signed-in members get this off the selling price.</CardDescription>
          </CardHeader>
          <CardContent>
            <DiscountChoice
              name="discount"
              allowNone
              mode={mode}
              pct={v.memberDiscountPct}
              inherited={inherited}
              disabled={readOnly}
              onChange={(m, pct) => {
                setMode(m);
                set('memberDiscountPct', pct);
              }}
            />
          </CardContent>
        </Card>

        {!readOnly && (
          <div className="grid gap-3 rounded-xl border border-border bg-card p-4">
            {error && (
              <p role="alert" className="text-sm font-medium text-red-600">
                {error}
              </p>
            )}
            <Button type="submit" pending={pending}>
              {pending ? 'Saving…' : id ? 'Save changes' : 'Add product'}
            </Button>
            {!id && <p className="text-xs text-muted-foreground">Next you can add photos.</p>}
          </div>
        )}
      </div>
    </form>
  );
}
