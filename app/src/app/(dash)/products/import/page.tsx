import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireStaff } from '@/features/auth/dal';
import { categoryOptions } from '@/features/categories/queries';
import { ImportForm } from '@/features/products/components/import-form';
import { COLUMNS, MAX_ROWS } from '@/features/products/sheet';

export const metadata: Metadata = { title: 'Import products' };

export default async function ImportPage() {
  await requireStaff('products.import');
  const categories = await categoryOptions();
  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader title="Import and export products" description="Add or update many products at once from Excel or CSV." back={{ href: '/products', label: 'Products' }} />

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
        <CardContent className="grid gap-2 text-sm text-ink-2">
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
            <b>sizes</b> lists the sizes customers choose from, separated by <code>;</code>, like <code>S; M; L=450; XL=1050/1100</code>. <code>=450</code> gives that size its own selling price; without it the size costs the product&apos;s selling price. <code>/1100</code> after a size&apos;s price is its MRP, shown crossed out. Leave it empty for a product without sizes.
          </p>
          <p>
            A column left out of the file keeps each product&apos;s current value. Up to {MAX_ROWS} rows per file, Excel (.xlsx) or CSV, under 4 MB.
          </p>
          <p className="text-xs text-muted-foreground">Columns: {COLUMNS.join(', ')}</p>
        </CardContent>
      </Card>

      <ImportForm />
    </div>
  );
}
