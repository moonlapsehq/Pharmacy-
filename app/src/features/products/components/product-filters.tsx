'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { CategoryOption } from '@/features/categories/queries';
import { fieldCls } from '@/lib/ui';
import { PAGE_SIZES, PRODUCT_MARKS, PRODUCT_SORTS, PRODUCT_STATUSES, productListHref, type ProductListQuery } from '../schema';

const sel = `${fieldCls} h-10 w-full`;
const lbl = 'grid gap-1 text-xs font-medium text-muted-foreground';

/**
 * Search, filters and sorting for the product list. A plain GET form: the filters live in the URL, so a
 * filtered list can be bookmarked or shared, and Back works. Picking a category limits the subcategories.
 */
export function ProductFilters({ query, categories }: { query: ProductListQuery; categories: CategoryOption[] }) {
  const [category, setCategory] = useState(query.category ?? '');
  const subs = categories.find((c) => c.id === category)?.subcategories ?? [];
  const filtered = productListHref({ ...query, page: 1, sort: 'recent', size: 50 }) !== '/products';

  return (
    <form className="grid gap-3 rounded-xl border border-border bg-card p-3" role="search" action="/products">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <label className={`${lbl} sm:col-span-2 lg:col-span-1`}>
          Search
          <input name="q" defaultValue={query.q} placeholder="Name, SKU or brand" aria-label="Search products" className={sel} />
        </label>
        <label className={lbl}>
          Category
          <select name="category" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category" className={sel}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className={lbl}>
          Subcategory
          <select key={category} name="sub" defaultValue={subs.some((s) => s.id === query.sub) ? query.sub : ''} aria-label="Subcategory" className={sel} disabled={!subs.length}>
            <option value="">{category ? (subs.length ? 'All subcategories' : 'No subcategories') : 'Choose a category first'}</option>
            {subs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))_auto]">
        <fieldset className={`${lbl} col-span-2 md:col-span-1`}>
          <legend className="mb-1">Price (Rs)</legend>
          <span className="flex items-center gap-2">
            <input name="min" type="number" min={0} step="any" inputMode="decimal" defaultValue={query.min} placeholder="From" aria-label="Lowest price" className={sel} />
            <span aria-hidden="true">–</span>
            <input name="max" type="number" min={0} step="any" inputMode="decimal" defaultValue={query.max} placeholder="To" aria-label="Highest price" className={sel} />
          </span>
        </fieldset>
        <label className={lbl}>
          Marked as
          <select name="flag" defaultValue={query.flag ?? ''} aria-label="Marked as" className={sel}>
            <option value="">Anything</option>
            {PRODUCT_MARKS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className={lbl}>
          Status
          <select name="status" defaultValue={query.status} aria-label="Status" className={sel}>
            {PRODUCT_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className={lbl}>
          Sort by
          <select name="sort" defaultValue={query.sort} aria-label="Sort by" className={sel}>
            {PRODUCT_SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className={lbl}>
          Per page
          <select name="size" defaultValue={String(query.size)} aria-label="Per page" className={sel}>
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="col-span-2 flex items-end gap-2 md:col-span-1">
          <Button type="submit" className="h-10 flex-1">
            Apply
          </Button>
          {filtered && (
            <Button variant="outline" className="h-10" nativeButton={false} render={<Link href="/products" />}>
              Clear
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
