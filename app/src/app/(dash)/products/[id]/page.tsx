import type { Metadata } from 'next';
import { requireStaff } from '@/features/auth/dal';
import { getDiscountRules } from '@/features/discounts/queries';
import { categoryOptions } from '@/features/categories/queries';
import { ProductForm } from '@/features/products/components/product-form';
import { productOr404 } from '@/features/products/queries';
import { toFormValues } from '@/features/products/schema';

export const metadata: Metadata = { title: 'Product details' };

export default async function ProductDetailsPage({ params }: PageProps<'/products/[id]'>) {
  await requireStaff('products.edit');
  const [product, categories, rules] = await Promise.all([productOr404((await params).id), categoryOptions(), getDiscountRules()]);
  // key: after a save, the form starts again from what was stored.
  return <ProductForm key={product.updatedAt.toISOString()} id={product.id} readOnly={!!product.archivedAt} categories={categories} rules={rules} initial={toFormValues(product)} />;
}
