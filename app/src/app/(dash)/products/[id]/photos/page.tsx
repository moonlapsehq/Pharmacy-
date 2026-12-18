import type { Metadata } from 'next';
import { EmptyState } from '@/components/empty-state';
import { requireStaff } from '@/features/auth/dal';
import { ProductPhotos } from '@/features/products/components/product-photos';
import { productImageUrl } from '@/features/products/photos';
import { productOr404 } from '@/features/products/queries';
import { env } from '@/lib/env';

export const metadata: Metadata = { title: 'Product photos' };

export default async function ProductPhotosPage({ params }: PageProps<'/products/[id]/photos'>) {
  await requireStaff('products.edit');
  const product = await productOr404((await params).id);
  if (product.archivedAt) return <EmptyState title="Photos are locked" description="Restore the product to add or change photos." />;
  return <ProductPhotos productId={product.id} images={product.images.map((i) => ({ id: i.id, url: productImageUrl(env.SUPABASE_URL, i.path, 600) }))} />;
}
