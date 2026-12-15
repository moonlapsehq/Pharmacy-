import type { Metadata } from 'next';
import { BackLink } from '@/components/back-link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { listCategories } from '@/lib/catalog-queries';
import { requireStaff } from '@/lib/dal';
import { COLUMNS, MAX_ROWS } from '@/lib/product-sheet';
import { ImportForm } from './import-form';

export const metadata: Metadata = { title: 'Import products' };

export default async function ImportPage() {
  await requireStaff('products.import');
  const categories = await listCategories();
  return (
    <div className="grid max-w-3xl gap-6">
      <BackLink href="/products">Products</BackLink>
      <h1 className="display text-[26px] sm:text-[30px]">Import and export products</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">1. Get the sheet</CardTitle>
          <CardDescription>Start from the template, or export the current products, change them in Excel, and import them back.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3 text-sm">
          <a download className="font-medium text-brand-text hover:underline" href="/products/export?template=1">
            Download empty template
          </a>
          <a download className="font-medium text-brand-text hover:underline" href="/products/export">
            Export all products
          </a>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">2. Fill it in</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm text-slate-700">
          <p>
            <b>Required:</b> sku, name, category. A row whose SKU already exists updates that product; a new SKU adds a product (hidden until <code>published</code> is yes).
          </p>
          <p>
            <b>category</b> must be one of: {categories.map((c) => c.name).join(', ')}.
          </p>
          <p>
            <b>price</b> and <b>mrp</b> are numbers like 700 or 12.50. An empty price shows &quot;Ask the price on WhatsApp&quot;. Yes/no columns take yes or no.
          </p>
          <p>
            A column left out of the file keeps each product&apos;s current value. Up to {MAX_ROWS} rows per file, Excel (.xlsx) or CSV, under 4 MB.
          </p>
          <p className="text-xs text-slate-500">Columns: {COLUMNS.join(', ')}</p>
        </CardContent>
      </Card>

      <ImportForm />
    </div>
  );
}
