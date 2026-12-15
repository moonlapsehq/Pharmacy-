import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { listCategories } from "@/lib/catalog-queries";
import { requireStaff } from "@/lib/dal";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Add product" };

export default async function NewProductPage() {
  await requireStaff("products.edit");
  const categories = await listCategories();
  return (
    <div className="grid gap-6">
      <BackLink href="/products">Products</BackLink>
      <h1 className="display text-[26px] sm:text-[30px]">Add product</h1>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <ProductForm
          categories={categories.map(({ id, name, subcategories }) => ({
            id,
            name,
            subcategories,
          }))}
        />
        <aside className="rounded-xl border border-dashed border-border-strong p-5 text-sm text-muted-foreground lg:sticky lg:top-20">
          <p className="font-semibold text-foreground">Photos</p>
          <p className="mt-1">
            Add photos after you save the product. New products stay hidden from
            the website until you turn on &quot;Show on website&quot;.
          </p>
        </aside>
      </div>
    </div>
  );
}
