import type { Metadata } from 'next';
import Link from 'next/link';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { listCategories, listProducts, PAGE_SIZE, type ProductStatus } from '@/lib/catalog-queries';
import { requireStaff } from '@/lib/dal';
import { env } from '@/lib/env';
import { productImageUrl } from '@/lib/product-images';
import { can } from '@/lib/roles';
import { fieldCls } from '@/lib/ui';
import { ProductTable } from './product-table';

export const metadata: Metadata = { title: 'Products' };

const STATUSES: { value: ProductStatus; label: string }[] = [
  { value: 'all', label: 'All (not archived)' },
  { value: 'published', label: 'On the website' },
  { value: 'draft', label: 'Hidden (drafts)' },
  { value: 'no-price', label: 'No price' },
  { value: 'no-photo', label: 'No photo' },
  { value: 'archived', label: 'Archived' },
];

const Query = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  category: z.uuid().optional().catch(undefined),
  status: z.enum(['all', 'published', 'draft', 'archived', 'no-price', 'no-photo']).catch('all'),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});

export default async function ProductsPage({ searchParams }: PageProps<'/products'>) {
  const me = await requireStaff('products.edit');
  const f = Query.parse(await searchParams);
  const [{ rows, total }, categories] = await Promise.all([
    listProducts({ q: f.q, categoryId: f.category, status: f.status, page: f.page }),
    listCategories(),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (page: number) => {
    const u = new URLSearchParams();
    if (f.q) u.set('q', f.q);
    if (f.category) u.set('category', f.category);
    if (f.status !== 'all') u.set('status', f.status);
    if (page > 1) u.set('page', String(page));
    return `/products${u.size ? `?${u}` : ''}`;
  };

  return (
    <div className="grid gap-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="display text-[26px] sm:text-[30px]">Products</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            <span className="num">{total}</span> {total === 1 ? 'product' : 'products'} · prices, photos and what shows on the website
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can(me.role, 'products.import') && (
            <Button variant="outline" nativeButton={false} render={<Link href="/products/import" />}>
              Import / export
            </Button>
          )}
          <Button nativeButton={false} render={<Link href="/products/new" />}>
            + Add product
          </Button>
        </div>
      </header>

      <form className="grid gap-2 rounded-xl border border-border bg-card p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_14rem_12rem_auto]" role="search">
        <input name="q" defaultValue={f.q} placeholder="Search name, SKU or brand" aria-label="Search products" className={`${fieldCls} h-10 w-full sm:col-span-2 lg:col-span-1`} />
        <select name="category" defaultValue={f.category ?? ''} aria-label="Category" className={`${fieldCls} h-10 w-full`}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={f.status} aria-label="Status" className={`${fieldCls} h-10 w-full`}>
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      <ProductTable
        archivedView={f.status === 'archived'}
        canDelete={can(me.role, 'products.delete')}
        rows={rows.map((r) => ({
          id: r.id,
          sku: r.sku,
          name: r.name,
          brand: r.brand,
          category: r.category,
          price: r.price,
          mrp: r.mrp,
          published: r.published,
          archived: !!r.archivedAt,
          rx: r.rxRequired,
          offer: r.specialOffer,
          photo: r.photo ? productImageUrl(env.SUPABASE_URL, r.photo, 600) : null,
        }))}
      />

      {pages > 1 && (
        <nav className="flex items-center gap-3 text-sm" aria-label="Pages">
          {f.page > 1 && <Link className="font-medium text-brand-text hover:underline" href={qs(f.page - 1)}>Previous</Link>}
          <span className="num text-muted-foreground">
            Page {f.page} of {pages}
          </span>
          {f.page < pages && <Link className="font-medium text-brand-text hover:underline" href={qs(f.page + 1)}>Next</Link>}
        </nav>
      )}
    </div>
  );
}
