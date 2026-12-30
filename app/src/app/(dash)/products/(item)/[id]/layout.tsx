import { PageHeader } from '@/components/layout/page-header';
import { TabsNav } from '@/components/layout/tabs-nav';
import { requireStaff } from '@/features/auth/dal';
import { can } from '@/features/auth/roles';
import { ProductActionsMenu } from '@/features/products/components/product-actions-menu';
import { ProductStatus } from '@/features/products/components/product-status';
import { productOr404 } from '@/features/products/queries';

/** Header and tabs shared by a product's Details and Photos pages. Each page still checks access itself. */
export default async function ProductLayout({ params, children }: LayoutProps<'/products/[id]'>) {
  const me = await requireStaff('products.edit');
  const product = await productOr404((await params).id);
  const archived = !!product.archivedAt;
  const base = `/products/${product.id}`;

  return (
    <div className="grid gap-6">
      <div className="grid gap-4">
        <PageHeader
          title={product.name}
          back={{ href: '/products', label: 'Products' }}
          badges={<ProductStatus archived={archived} published={product.published} outOfStock={product.outOfStock} rx={product.rxRequired} offer={product.specialOffer} />}
          description={
            <span className="num">
              SKU {product.sku}
              {product.brand ? ` · ${product.brand}` : ''}
            </span>
          }
          actions={<ProductActionsMenu id={product.id} name={product.name} archived={archived} canDelete={can(me.role, 'products.delete')} />}
        />
        <TabsNav
          label="Product sections"
          items={[
            { href: base, label: 'Details' },
            { href: `${base}/photos`, label: 'Photos', count: product.images.length },
          ]}
        />
      </div>
      {archived && (
        <p className="rounded-xl border border-border bg-surface-raised px-4 py-3 text-sm text-ink-2">
          This product is archived: it is hidden from the website and can&apos;t be edited. Restore it from the <b>More</b> menu to make changes.
        </p>
      )}
      {children}
    </div>
  );
}
