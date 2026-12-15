import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getProduct, listCategories } from "@/lib/catalog-queries";
import { requireStaff } from "@/lib/dal";
import { env } from "@/lib/env";
import { productImageUrl } from "@/lib/product-images";
import { can } from "@/lib/roles";
import { ProductForm } from "../product-form";
import { ProductLifecycle } from "./product-lifecycle";
import { ProductPhotos } from "./product-photos";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({
  params,
}: PageProps<"/products/[id]">) {
  const me = await requireStaff("products.edit");
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const [product, categories] = await Promise.all([
    getProduct(id.data),
    listCategories(),
  ]);
  if (!product) notFound();
  const archived = !!product.archivedAt;

  return (
    <div className="grid gap-6">
      <BackLink href="/products">Products</BackLink>
      <header>
        <h1 className="display text-[26px] sm:text-[30px]">{product.name}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          SKU {product.sku}
          {archived ? " · Archived" : ""}
        </p>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <ProductForm
          id={product.id}
          disabled={archived}
          categories={categories.map(({ id, name, subcategories }) => ({
            id,
            name,
            subcategories,
          }))}
          initial={{
            sku: product.sku,
            name: product.name,
            brand: product.brand ?? "",
            categoryId: product.categoryId,
            subcategoryId: product.subcategoryId,
            pack: product.pack ?? "",
            price: product.price ?? "",
            mrp: product.mrp ?? "",
            shortDesc: product.shortDesc ?? "",
            usage: product.usage ?? "",
            storage: product.storage ?? "",
            complianceNote: product.complianceNote ?? "",
            published: product.published,
            featured: product.featured,
            bestseller: product.bestseller,
            newArrival: product.newArrival,
            specialOffer: product.specialOffer,
            rxRequired: product.rxRequired,
            discountEligible: product.discountEligible,
          }}
        />
        <aside className="grid gap-6 lg:sticky lg:top-20">
          {!archived && (
            <ProductPhotos
              productId={product.id}
              images={product.images.map((i) => ({
                id: i.id,
                url: productImageUrl(env.SUPABASE_URL, i.path, 600),
              }))}
            />
          )}
          <ProductLifecycle
            id={product.id}
            archived={archived}
            canDelete={can(me.role, "products.delete")}
          />
        </aside>
      </div>
    </div>
  );
}
