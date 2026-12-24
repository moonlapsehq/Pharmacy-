'use client';
import { Package, Search, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { fieldCls } from '@/lib/ui';

export type PickerProduct = { id: string; name: string; sku: string; categoryId: string; subcategoryId: string | null };
export type PickerCatalog = { products: PickerProduct[]; categories: { id: string; name: string; subcategories: { id: string; name: string }[] }[] };

const selectCls = `${fieldCls} h-10 w-full`;

/**
 * "Is this post about a product?" Pick it by category, then subcategory, then product, or search
 * by name or SKU. The product's page on the website then links to this post.
 */
export function RelatedProduct({ catalog, value, onChange, disabled }: { catalog: PickerCatalog; value: string | null; onChange: (id: string | null) => void; disabled: boolean }) {
  const [catId, setCatId] = useState('');
  const [subId, setSubId] = useState('');
  const [q, setQ] = useState('');
  const chosen = value ? catalog.products.find((p) => p.id === value) : null;
  const cat = catalog.categories.find((c) => c.id === catId);
  const inCat = catalog.products.filter((p) => p.categoryId === catId && (!subId || p.subcategoryId === subId));
  const needle = q.trim().toLowerCase();
  const hits = needle ? catalog.products.filter((p) => p.name.toLowerCase().includes(needle) || p.sku.toLowerCase().includes(needle)).slice(0, 8) : [];
  const where = (p: PickerProduct) => {
    const c = catalog.categories.find((x) => x.id === p.categoryId);
    const s = c?.subcategories.find((x) => x.id === p.subcategoryId);
    return [c?.name, s?.name].filter(Boolean).join(' › ');
  };
  const pick = (id: string) => {
    onChange(id);
    setQ('');
    setCatId('');
    setSubId('');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Related product</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {value && (
          <div className="flex items-start justify-between gap-2 rounded-lg border border-border bg-brand-surface/40 p-3">
            <span className="flex min-w-0 gap-2">
              <Package size={16} className="mt-0.5 shrink-0 text-brand-text" />
              <span className="min-w-0">
                <span className="block font-medium text-foreground">{chosen?.name ?? 'A product that was removed'}</span>
                {chosen && (
                  <span className="block text-xs text-muted-foreground">
                    <span className="font-mono">{chosen.sku}</span> · {where(chosen)}
                  </span>
                )}
              </span>
            </span>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove the related product" disabled={disabled} onClick={() => onChange(null)}>
              <X />
            </Button>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          {value ? 'Its page on the website shows a link to this post. Pick another product below to change it.' : 'Optional. If this post is about one product, pick it and the product page will link to this post.'}
        </p>

        <div className="grid gap-2">
          <Label htmlFor="rp-search">Search products</Label>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
            <Input id="rp-search" value={q} disabled={disabled} placeholder="Name or SKU" className="pl-9" onChange={(e) => setQ(e.target.value)} />
          </div>
          {needle && (
            <ul className="grid gap-1" aria-label="Matching products">
              {hits.length ? (
                hits.map((p) => (
                  <li key={p.id}>
                    <button type="button" disabled={disabled} onClick={() => pick(p.id)} className="w-full rounded-md border border-border px-3 py-2 text-left text-sm hover:border-primary hover:bg-brand-surface/40">
                      <span className="block font-medium text-foreground">{p.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        <span className="font-mono">{p.sku}</span> · {where(p)}
                      </span>
                    </button>
                  </li>
                ))
              ) : (
                <li className="text-xs text-muted-foreground">No product matches “{q.trim()}”.</li>
              )}
            </ul>
          )}
        </div>

        <div className="grid gap-2">
          <span className="text-sm font-medium">Or browse</span>
          <select aria-label="Category" className={selectCls} value={catId} disabled={disabled} onChange={(e) => (setCatId(e.target.value), setSubId(''))}>
            <option value="">Choose a category</option>
            {catalog.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {cat && cat.subcategories.length > 0 && (
            <select aria-label="Subcategory" className={selectCls} value={subId} disabled={disabled} onChange={(e) => setSubId(e.target.value)}>
              <option value="">All subcategories</option>
              {cat.subcategories.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          {cat && (
            <select aria-label="Product" className={selectCls} value="" disabled={disabled || !inCat.length} onChange={(e) => e.target.value && pick(e.target.value)}>
              <option value="">{inCat.length ? 'Choose the product' : 'No products here'}</option>
              {inCat.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
