import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { requireStaff } from '@/features/auth/dal';
import { AddCategoryButton } from '@/features/categories/components/add-category-button';
import { CategoryTable } from '@/features/categories/components/category-table';
import { listCategories } from '@/features/categories/queries';

export const metadata: Metadata = { title: 'Categories' };

export default async function CategoriesPage() {
  await requireStaff('categories.manage');
  const categories = await listCategories();
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Categories"
        description="The website's product sections. Open one to rename it, reorder it, hide it or manage its subcategories."
        actions={<AddCategoryButton />}
      />
      <CategoryTable categories={categories} />
    </div>
  );
}
