import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireStaff } from '@/features/auth/dal';
import { listCategories } from '@/features/categories/queries';
import { DiscountSettingsForm } from '@/features/discounts/components/discount-settings-form';
import { getDiscountRules, productDiscountCounts } from '@/features/discounts/queries';
import { plural } from '@/lib/format';

export const metadata: Metadata = { title: 'Member discount' };

export default async function DiscountsPage() {
  await requireStaff('categories.manage');
  const [rules, categories, counts] = await Promise.all([getDiscountRules(), listCategories(), productDiscountCounts()]);
  const own = categories.filter((c) => c.memberDiscountPct !== null);

  return (
    <div className="grid gap-6">
      <PageHeader title="Member discount" description="How much signed-in members save. The most specific rate wins: product, then category, then the standard rate." />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <DiscountSettingsForm key={`${rules.standardPct}|${rules.onRx}`} standardPct={rules.standardPct} onRx={rules.onRx} />
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Exceptions</CardTitle>
            <CardDescription>Categories and products with a rate of their own.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm">
            <div className="grid gap-2">
              <p className="font-medium">Categories</p>
              {own.length ? (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {own.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2">
                      <Link href={`/categories/${c.id}`} className="font-medium hover:text-brand-text hover:underline">
                        {c.name}
                      </Link>
                      <span className="num">{Number(c.memberDiscountPct)}%</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">None: every category uses the standard rate. Open a category to set its own.</p>
              )}
            </div>
            <div className="grid gap-1">
              <p className="font-medium">Products</p>
              <Link href="/products?flag=custom-discount" className="hover:text-brand-text hover:underline">
                {plural(counts.own, 'product')} with their own rate
              </Link>
              <Link href="/products?flag=no-discount" className="hover:text-brand-text hover:underline">
                {plural(counts.none, 'product')} with no member discount
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
