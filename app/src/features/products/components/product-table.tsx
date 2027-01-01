'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { formatRs, plural } from '@/lib/format';
import { setProductsState, type StateOp } from '../actions';
import { ProductStatus } from './product-status';

export type ProductRow = {
  id: string;
  sku: string;
  name: string;
  brand: string | null;
  category: string;
  subcategory: string | null;
  featured: boolean;
  /** Member discount in percent, and where it comes from. */
  discount: number;
  discountFrom: 'none' | 'product' | 'category' | 'standard';
  price: string | null;
  mrp: string | null;
  published: boolean;
  archived: boolean;
  outOfStock: boolean;
  rx: boolean;
  offer: boolean;
  photo: string | null;
};

const DISCOUNT_FROM = { none: 'turned off', product: 'own rate', category: 'category', standard: 'standard' } as const;

const BULK: Record<StateOp, { label: string; done: string }> = {
  publish: { label: 'Show on website', done: 'now on the website' },
  unpublish: { label: 'Hide', done: 'hidden' },
  archive: { label: 'Archive', done: 'archived' },
  restore: { label: 'Restore', done: 'restored' },
};

export function ProductTable({ rows, archivedView }: { rows: ProductRow[]; archivedView: boolean }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const { pending, run } = useAction();
  const all = rows.length > 0 && picked.size === rows.length;
  const toggle = (id: string) =>
    setPicked((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const bulk = (op: StateOp) =>
    run(() => setProductsState([...picked], op), {
      success: (r) => `${plural(r.changed, 'product')} ${BULK[op].done}.`,
      onSuccess: () => setPicked(new Set()),
    });

  if (!rows.length) return <EmptyState title="No products here" description="Change the filters, or add a product." />;

  return (
    <div className="grid gap-3">
      {picked.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-brand-surface px-4 py-2.5 text-sm">
          <span className="mr-1 font-semibold text-brand-text">{picked.size} selected</span>
          {(archivedView ? (['restore'] as const) : (['publish', 'unpublish', 'archive'] as const)).map((op) => (
            <Button key={op} size="sm" variant="outline" disabled={pending} onClick={() => bulk(op)}>
              {BULK[op].label}
            </Button>
          ))}
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <input type="checkbox" aria-label="Select all" className="size-4" checked={all} onChange={() => setPicked(all ? new Set() : new Set(rows.map((r) => r.id)))} />
              </TableHead>
              <TableHead className="w-14">
                <span className="sr-only">Photo</span>
              </TableHead>
              <TableHead>Product</TableHead>
              <TableHead>Category</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead className="text-right">Member</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <input type="checkbox" className="size-4" aria-label={`Select ${r.name}`} checked={picked.has(r.id)} onChange={() => toggle(r.id)} />
                </TableCell>
                <TableCell>
                  {r.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- already resized WebP from storage
                    <img src={r.photo} alt="" width={40} height={40} loading="lazy" className="size-11 rounded-lg border border-border bg-white object-contain" />
                  ) : (
                    <span className="flex size-11 items-center justify-center rounded-lg border border-dashed border-border-strong text-muted-foreground" aria-label="No photo">
                      <ImageOff size={16} />
                    </span>
                  )}
                </TableCell>
                <TableCell fill className="md:w-3/5">
                  <Link href={`/products/${r.id}`} title={r.name} className="line-clamp-2 font-semibold hover:text-brand-text hover:underline">
                    {r.name}
                  </Link>
                  <p className="num truncate text-xs text-muted-foreground">
                    {r.sku}
                    {r.brand ? ` · ${r.brand}` : ''}
                  </p>
                </TableCell>
                <TableCell fill className="text-sm text-ink-2 md:w-2/5">
                  <span className="block truncate" title={r.category}>
                    {r.category}
                  </span>
                  {r.subcategory && <p className="truncate text-xs text-muted-foreground" title={r.subcategory}>{r.subcategory}</p>}
                </TableCell>
                <TableCell className="num text-right text-sm font-medium whitespace-nowrap">
                  {formatRs(r.price) ?? <span className="font-normal text-due">No price</span>}
                  {r.mrp && r.mrp !== r.price && <p className="text-xs font-normal text-muted-foreground line-through">{formatRs(r.mrp)}</p>}
                </TableCell>
                <TableCell className="num text-right text-sm whitespace-nowrap">
                  {r.discount ? `${r.discount}%` : <span className="text-muted-foreground">None</span>}
                  <p className="text-xs text-muted-foreground">{r.rx && !r.discount && (r.discountFrom === 'standard' || r.discountFrom === 'category') ? 'prescription' : DISCOUNT_FROM[r.discountFrom]}</p>
                </TableCell>
                <TableCell>
                  <ProductStatus archived={r.archived} published={r.published} outOfStock={r.outOfStock} rx={r.rx} offer={r.offer} featured={r.featured} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
