import type { Metadata } from 'next';
import Link from 'next/link';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { listCategories, listProducts, PAGE_SIZE, type ProductStatus } from '@/lib/catalog-queries';
import { requireStaff } from '@/lib/dal';
import { env } from '@/lib/env';
import { productImageUrl } from '@/lib/product-images';
import { can } from '@/lib/roles';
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
    <div className="grid max-w-6xl gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Products</h1>
          <p className="text-sm text-slate-600">{total} {total === 1 ? 'product' : 'products'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can(me.role, 'products.import') && (
            <Button variant="outline" nativeButton={false} render={<Link href="/products/import" />}>
              Import / export
            </Button>
          )}
          <Button nativeButton={false} render={<Link href="/products/new" />}>
            Add product
          </Button>
        </div>
      </header>

      <form className="flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={f.q} placeholder="Search name, SKU or brand" aria-label="Search products" className="h-9 min-w-56 flex-1 rounded-lg border bg-white px-3 text-sm" />
        <select name="category" defaultValue={f.category ?? ''} aria-label="Category" className="h-9 rounded-lg border bg-white px-2 text-sm">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={f.status} aria-label="Status" className="h-9 rounded-lg border bg-white px-2 text-sm">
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
          {f.page > 1 && <Link className="font-medium text-[#0047ab] hover:underline" href={qs(f.page - 1)}>Previous</Link>}
          <span className="text-slate-600">
            Page {f.page} of {pages}
          </span>
          {f.page < pages && <Link className="font-medium text-[#0047ab] hover:underline" href={qs(f.page + 1)}>Next</Link>}
        </nav>
      )}
    </div>
  );
}
