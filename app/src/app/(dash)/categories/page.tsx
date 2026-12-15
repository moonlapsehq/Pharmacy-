import type { Metadata } from 'next';
import { listCategories } from '@/lib/catalog-queries';
import { requireStaff } from '@/lib/dal';
import { CategoryCard } from './category-card';

export const metadata: Metadata = { title: 'Categories' };

export default async function CategoriesPage() {
  await requireStaff('categories.manage');
  const categories = await listCategories();
  return (
    <div className="grid max-w-4xl gap-6">
      <header>
        <h1 className="display text-[26px] sm:text-[30px]">Categories</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">The website&apos;s product sections. To add a brand-new section, ask Moonlapse: it also needs its own page and icon on the website.</p>
      </header>
      {categories.map((c) => (
        <CategoryCard key={c.id} category={c} />
      ))}
    </div>
  );
}
