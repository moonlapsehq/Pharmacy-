import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { requireStaff } from '@/features/auth/dal';
import { getDiscountRules } from '@/features/discounts/queries';
import { categoryOptions } from '@/features/categories/queries';
import { ProductForm } from '@/features/products/components/product-form';

export const metadata: Metadata = { title: 'Add product' };

export default async function NewProductPage() {
  await requireStaff('products.edit');
  const [categories, rules] = await Promise.all([categoryOptions(), getDiscountRules()]);
  return (
    <div className="grid gap-6">
      <PageHeader title="Add product" description="Photos come next, after the product is saved." back={{ href: '/products', label: 'Products' }} />
      <ProductForm categories={categories} rules={rules} />
    </div>
  );
}
