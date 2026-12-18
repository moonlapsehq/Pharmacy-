import { requireStaff } from '@/features/auth/dal';
import { productsCsv } from '@/features/products/export';

// GET /products/export → all non-archived products as CSV; ?template=1 → header row only.
export async function GET(req: Request) {
  await requireStaff('products.import');
  const { filename, body } = await productsCsv({ template: new URL(req.url).searchParams.has('template') });
  return new Response(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
