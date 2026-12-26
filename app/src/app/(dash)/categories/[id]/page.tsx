import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { requireStaff } from '@/features/auth/dal';
import { DeleteCategoryButton } from '@/features/categories/components/delete-category-button';
import { CategoryForm } from '@/features/categories/components/category-form';
import { CategoryPhoto } from '@/features/categories/components/category-photo';
import { SubcategoryList } from '@/features/categories/components/subcategory-list';
import { getCategory } from '@/features/categories/queries';
import { CategoryDiscountCard } from '@/features/discounts/components/category-discount-card';
import { getDiscountRules } from '@/features/discounts/queries';
import { productImageUrl } from '@/features/products/photos';
import { env } from '@/lib/env';
import { plural } from '@/lib/format';

export const metadata: Metadata = { title: 'Category' };

export default async function CategoryPage({ params }: PageProps<'/categories/[id]'>) {
  await requireStaff('categories.manage');
  const id = z.uuid().safeParse((await params).id);
  const category = id.success ? await getCategory(id.data) : null;
  if (!category) notFound();
  const rules = await getDiscountRules();

  return (
    <div className="grid gap-6">
      <PageHeader
        title={category.name}
        back={{ href: '/categories', label: 'Categories' }}
        badges={category.isActive ? <Badge variant="in">Shown</Badge> : <Badge variant="secondary">Hidden</Badge>}
        description={
          <>
            {plural(category.products, 'product')} · website address /{category.slug}
          </>
        }
        actions={
          <>
            <Button variant="outline" nativeButton={false} render={<Link href={`/products?category=${category.id}`} />}>
              View its products
            </Button>
            {category.products === 0 && <DeleteCategoryButton id={category.id} name={category.name} />}
          </>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid gap-6">
          <CategoryForm key={`${category.name}|${category.sort}|${category.isActive}`} id={category.id} initial={category} />
          <CategoryDiscountCard key={String(category.memberDiscountPct)} categoryId={category.id} pct={category.memberDiscountPct} standardPct={rules.standardPct} />
        </div>
        <div className="grid gap-6">
          <CategoryPhoto id={category.id} name={category.name} url={category.imagePath ? productImageUrl(env.SUPABASE_URL, category.imagePath, 600) : null} />
          <SubcategoryList categoryId={category.id} categoryName={category.name} subcategories={category.subcategories} />
        </div>
      </div>
    </div>
  );
}
