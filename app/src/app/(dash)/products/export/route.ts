import { asc, eq, isNull } from 'drizzle-orm';
import { db, t } from '@/db';
import { requireStaff } from '@/lib/dal';
import { COLUMNS, csvCell } from '@/lib/product-sheet';

// GET /products/export → all non-archived products as CSV; ?template=1 → header row only.
export async function GET(req: Request) {
  await requireStaff('products.import');
  const template = new URL(req.url).searchParams.has('template');
  const p = t.productsInJaimini;
  const rows = template
    ? []
    : await db
        .select({ product: p, category: t.categoriesInJaimini.name, subcategory: t.subcategoriesInJaimini.name })
        .from(p)
        .innerJoin(t.categoriesInJaimini, eq(t.categoriesInJaimini.id, p.categoryId))
        .leftJoin(t.subcategoriesInJaimini, eq(t.subcategoriesInJaimini.id, p.subcategoryId))
        .where(isNull(p.archivedAt))
        .orderBy(asc(t.categoriesInJaimini.sort), asc(p.name));
  const yes = (b: boolean) => (b ? 'yes' : 'no');
  const lines = [
    COLUMNS.join(','),
    ...rows.map(({ product: x, category, subcategory }) =>
      [
        x.sku, x.name, category, subcategory, x.brand, x.pack, x.price, x.mrp,
        yes(x.published), yes(x.featured), yes(x.bestseller), yes(x.newArrival), yes(x.specialOffer), yes(x.rxRequired), yes(x.discountEligible),
        x.shortDesc, x.usage, x.storage, x.complianceNote,
      ]
        .map(csvCell)
        .join(',')
    ),
  ];
  const name = template ? 'jaimini-products-template.csv' : `jaimini-products-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response('﻿' + lines.join('\r\n') + '\r\n', {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
