import { Button } from '@/components/ui/button';
import type { CategoryOption } from '@/features/categories/queries';
import { fieldCls } from '@/lib/ui';
import { PRODUCT_STATUSES, type ProductListQuery } from '../schema';

/** Search and filters for the product list. A plain GET form: the filters live in the URL, so they can be bookmarked and shared. */
export function ProductFilters({ query, categories }: { query: ProductListQuery; categories: CategoryOption[] }) {
  return (
    <form className="grid gap-2 rounded-xl border border-border bg-card p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_14rem_12rem_auto]" role="search">
      <input name="q" defaultValue={query.q} placeholder="Search name, SKU or brand" aria-label="Search products" className={`${fieldCls} h-10 w-full sm:col-span-2 lg:col-span-1`} />
      <select name="category" defaultValue={query.category ?? ''} aria-label="Category" className={`${fieldCls} h-10 w-full`}>
        <option value="">All categories</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <select name="status" defaultValue={query.status} aria-label="Status" className={`${fieldCls} h-10 w-full`}>
        {PRODUCT_STATUSES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      <Button type="submit" variant="outline">
        Filter
      </Button>
    </form>
  );
}
