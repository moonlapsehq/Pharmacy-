import 'server-only';
import { asc, eq, isNull } from 'drizzle-orm';
import { db, t } from '@/db';
import { sizesToCell } from './schema';
import { COLUMNS, csvCell } from './sheet';

const p = t.productsInJaimini;
const c = t.categoriesInJaimini;
const sc = t.subcategoriesInJaimini;
const yes = (b: boolean) => (b ? 'yes' : 'no');

/** All non-archived products as CSV in the import layout (template: header row only). Opens cleanly in Excel. */
export async function productsCsv({ template }: { template: boolean }) {
  const rows = template
    ? []
    : await db
        .select({ product: p, category: c.name, subcategory: sc.name })
        .from(p)
        .innerJoin(c, eq(c.id, p.categoryId))
        .leftJoin(sc, eq(sc.id, p.subcategoryId))
        .where(isNull(p.archivedAt))
        .orderBy(asc(c.sort), asc(p.name));
  const lines = [
    COLUMNS.join(','),
    ...rows.map(({ product: x, category, subcategory }) =>
      [
        x.sku, x.name, category, subcategory, x.brand, x.pack, x.price, x.mrp,
        yes(x.published), yes(x.featured), yes(x.bestseller), yes(x.newArrival), yes(x.specialOffer), yes(x.rxRequired), yes(x.discountEligible), yes(x.outOfStock),
        x.memberDiscountPct === null ? null : String(Number(x.memberDiscountPct)),
        x.shortDesc, x.usage, x.storage, x.complianceNote, sizesToCell(x.sizes),
      ]
        .map(csvCell)
        .join(',')
    ),
  ];
  return {
    filename: template ? 'jaimini-products-template.csv' : `jaimini-products-${new Date().toISOString().slice(0, 10)}.csv`,
    body: '﻿' + lines.join('\r\n') + '\r\n', // BOM: Excel reads it as UTF-8 (Nepali text)
  };
}
