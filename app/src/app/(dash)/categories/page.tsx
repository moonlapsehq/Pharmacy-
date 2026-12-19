import type { Metadata } from 'next';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/page-header';
import { Pagination } from '@/components/pagination';
import { Button } from '@/components/ui/button';
import { requireStaff } from '@/features/auth/dal';
import { AddCategoryButton } from '@/features/categories/components/add-category-button';
import { CategoryTable } from '@/features/categories/components/category-table';
import { pageCategories } from '@/features/categories/queries';
import { getDiscountRules } from '@/features/discounts/queries';
import { showing } from '@/lib/pages';
import { fieldCls } from '@/lib/ui';

export const metadata: Metadata = { title: 'Categories' };

const Query = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
});
const href = (q: string | undefined, page: number) => {
  const u = new URLSearchParams();
  if (q) u.set('q', q);
  if (page > 1) u.set('page', String(page));
  return `/categories${u.size ? `?${u}` : ''}`;
};

export default async function CategoriesPage({ searchParams }: PageProps<'/categories'>) {
  await requireStaff('categories.manage');
  const { q, page } = Query.parse(await searchParams);
  const [{ rows, total, pages }, rules] = await Promise.all([pageCategories({ q, page }), getDiscountRules()]);
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Categories"
        description="The website's product sections. Open one to edit it and manage its subcategories."
        actions={<AddCategoryButton />}
      />
      <form className="flex gap-2 rounded-xl border border-border bg-card p-3" role="search" action="/categories">
        <input name="q" defaultValue={q} placeholder="Search categories" aria-label="Search categories" className={`${fieldCls} h-10 w-full`} />
        <Button type="submit" variant="outline" className="h-10">
          Search
        </Button>
      </form>
      <CategoryTable categories={rows} standardPct={rules.standardPct} />
      <Pagination page={page} pages={pages} hasNext={page < pages} href={(p) => href(q, p)} summary={showing(page, 25, total)} />
    </div>
  );
}
