import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { getProduct, listCategories } from '@/lib/catalog-queries';
import { requireStaff } from '@/lib/dal';
import { env } from '@/lib/env';
import { productImageUrl } from '@/lib/product-images';
import { can } from '@/lib/roles';
import { ProductForm } from '../product-form';
import { ProductLifecycle } from './product-lifecycle';
import { ProductPhotos } from './product-photos';

export const metadata: Metadata = { title: 'Edit product' };

export default async function EditProductPage({ params }: PageProps<'/products/[id]'>) {
  const me = await requireStaff('products.edit');
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const [product, categories] = await Promise.all([getProduct(id.data), listCategories()]);
  if (!product) notFound();
  const archived = !!product.archivedAt;

  return (
    <div className="grid max-w-3xl gap-6">
      <Link href="/products" className="text-sm text-[#0047ab] hover:underline">
        ← Products
      </Link>
      <header>
        <h1 className="text-2xl font-semibold">{product.name}</h1>
        <p className="text-sm text-slate-600">SKU {product.sku}{archived ? ' · Archived' : ''}</p>
      </header>
      {!archived && (
        <ProductPhotos
          productId={product.id}
          images={product.images.map((i) => ({ id: i.id, url: productImageUrl(env.SUPABASE_URL, i.path, 600) }))}
        />
      )}
      <ProductForm
        id={product.id}
        disabled={archived}
        categories={categories.map(({ id, name, subcategories }) => ({ id, name, subcategories }))}
        initial={{
          sku: product.sku,
          name: product.name,
          brand: product.brand ?? '',
          categoryId: product.categoryId,
          subcategoryId: product.subcategoryId,
          pack: product.pack ?? '',
          price: product.price ?? '',
          mrp: product.mrp ?? '',
          shortDesc: product.shortDesc ?? '',
          usage: product.usage ?? '',
          storage: product.storage ?? '',
          complianceNote: product.complianceNote ?? '',
          published: product.published,
          featured: product.featured,
          bestseller: product.bestseller,
          newArrival: product.newArrival,
          specialOffer: product.specialOffer,
          rxRequired: product.rxRequired,
          discountEligible: product.discountEligible,
        }}
      />
      <ProductLifecycle id={product.id} archived={archived} canDelete={can(me.role, 'products.delete')} />
    </div>
  );
}
