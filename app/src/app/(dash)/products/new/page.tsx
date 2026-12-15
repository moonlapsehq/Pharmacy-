import type { Metadata } from 'next';
import Link from 'next/link';
import { listCategories } from '@/lib/catalog-queries';
import { requireStaff } from '@/lib/dal';
import { ProductForm } from '../product-form';

export const metadata: Metadata = { title: 'Add product' };

export default async function NewProductPage() {
  await requireStaff('products.edit');
  const categories = await listCategories();
  return (
    <div className="grid max-w-3xl gap-5">
      <Link href="/products" className="text-sm text-[#0047ab] hover:underline">
        ← Products
      </Link>
      <h1 className="text-2xl font-semibold">Add product</h1>
      <ProductForm categories={categories.map(({ id, name, subcategories }) => ({ id, name, subcategories }))} />
    </div>
  );
}
