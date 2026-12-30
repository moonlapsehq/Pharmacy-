import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { Pagination } from '@/components/pagination';
import { Button } from '@/components/ui/button';
import { requireStaff } from '@/features/auth/dal';
import { can } from '@/features/auth/roles';
import { categoryOptions } from '@/features/categories/queries';
import { ProductFilters } from '@/features/products/components/product-filters';
import { ProductTable } from '@/features/products/components/product-table';
import { productImageUrl } from '@/features/products/photos';
import { listProducts } from '@/features/products/queries';
import { getDiscountRules } from '@/features/discounts/queries';
import { discountSource, memberDiscountPct } from '@/features/discounts/rules';
import { showing } from '@/lib/pages';
import { ProductListQuery, productListHref } from '@/features/products/schema';
import { PublishCard } from '@/features/publish/components/publish-card';
import { publishStatus } from '@/features/publish/queries';
import { env } from '@/lib/env';
import { plural } from '@/lib/format';

export const metadata: Metadata = { title: 'Products' };

export default async function ProductsPage({ searchParams }: PageProps<'/products'>) {
  const me = await requireStaff('products.edit');
  const query = ProductListQuery.parse(await searchParams);
  const [{ rows, total, pages }, categories, publish, rules] = await Promise.all([listProducts(query), categoryOptions(), publishStatus(), getDiscountRules()]);

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Products"
        description={`${plural(total, 'product')} · prices, photos and what shows on the website`}
        actions={
          <>
            {can(me.role, 'products.import') && (
              <Button variant="outline" nativeButton={false} render={<Link href="/products/import" />}>
                Import / export
              </Button>
            )}
            <Button nativeButton={false} render={<Link href="/products/new" />}>
              <Plus /> Add product
            </Button>
          </>
        }
      />
      <PublishCard {...publish} />
      <ProductFilters key={productListHref(query)} query={query} categories={categories} />
      <ProductTable
        archivedView={query.status === 'archived'}
        rows={rows.map((r) => ({
          id: r.id,
          sku: r.sku,
          name: r.name,
          brand: r.brand,
          category: r.category,
          subcategory: r.subcategory,
          featured: r.featured,
          discount: memberDiscountPct(r, r.categoryDiscountPct, rules),
          discountFrom: discountSource(r, r.categoryDiscountPct),
          price: r.price,
          mrp: r.mrp,
          published: r.published,
          archived: !!r.archivedAt,
          outOfStock: r.outOfStock,
          rx: r.rxRequired,
          offer: r.specialOffer,
          photo: r.photo ? productImageUrl(env.SUPABASE_URL, r.photo, 600) : null,
        }))}
      />
      <Pagination page={query.page} pages={pages} hasNext={query.page < pages} href={(page) => productListHref({ ...query, page })} summary={showing(query.page, query.size, total)} />
    </div>
  );
}
