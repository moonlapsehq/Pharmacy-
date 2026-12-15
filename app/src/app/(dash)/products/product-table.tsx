'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { ImageOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { setProductsState } from './actions';

type Row = {
  id: string;
  sku: string;
  name: string;
  brand: string | null;
  category: string;
  price: string | null;
  mrp: string | null;
  published: boolean;
  archived: boolean;
  rx: boolean;
  offer: boolean;
  photo: string | null;
};

export const rs = (v: string | null) => (v === null ? null : `Rs ${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);

export function ProductTable({ rows, archivedView }: { rows: Row[]; archivedView: boolean; canDelete: boolean }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const router = useRouter();
  const all = rows.length > 0 && picked.size === rows.length;

  function bulk(op: 'publish' | 'unpublish' | 'archive' | 'restore', label: string) {
    start(async () => {
      const r = await setProductsState([...picked], op);
      if (!r.ok) return void toast.error(r.error);
      toast.success(`${r.changed} ${r.changed === 1 ? 'product' : 'products'} ${label}.`);
      setPicked(new Set());
      router.refresh();
    });
  }

  if (!rows.length)
    return (
      <div className="rounded-xl border border-border bg-card px-6 py-14 text-center">
        <p className="font-semibold">No products here</p>
        <p className="mt-1 text-sm text-muted-foreground">Change the filters, or add a product.</p>
      </div>
    );

  return (
    <div className="grid gap-3">
      {picked.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-brand-surface px-4 py-2.5 text-sm">
          <span className="mr-1 font-semibold text-brand-text">{picked.size} selected</span>
          {archivedView ? (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => bulk('restore', 'restored')}>
              Restore
            </Button>
          ) : (
            <>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => bulk('publish', 'now on the website')}>
                Show on website
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => bulk('unpublish', 'hidden')}>
                Hide
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => bulk('archive', 'archived')}>
                Archive
              </Button>
            </>
          )}
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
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
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <input
                    type="checkbox"
                    className="size-4"
                    aria-label={`Select ${r.name}`}
                    checked={picked.has(r.id)}
                    onChange={() => {
                      const next = new Set(picked);
                      if (next.has(r.id)) next.delete(r.id);
                      else next.add(r.id);
                      setPicked(next);
                    }}
                  />
                </TableCell>
                <TableCell>
                  {r.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- already resized WebP from storage
                    <img src={r.photo} alt="" width={40} height={40} loading="lazy" className="size-11 rounded-lg border border-border bg-white object-contain" />
                  ) : (
                    <span className="flex size-11 items-center justify-center rounded-lg border border-dashed border-border-strong text-muted-foreground" aria-label="No photo"><ImageOff size={16} /></span>
                  )}
                </TableCell>
                <TableCell>
                  <Link href={`/products/${r.id}`} className="font-semibold hover:text-brand-text hover:underline">
                    {r.name}
                  </Link>
                  <p className="num text-xs text-muted-foreground">
                    {r.sku}
                    {r.brand ? ` · ${r.brand}` : ''}
                  </p>
                </TableCell>
                <TableCell className="text-sm text-ink-2">{r.category}</TableCell>
                <TableCell className="num text-right text-sm font-medium whitespace-nowrap">
                  {rs(r.price) ?? <span className="font-normal text-due">No price</span>}
                  {r.mrp && r.mrp !== r.price && <p className="text-xs font-normal text-muted-foreground line-through">{rs(r.mrp)}</p>}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {r.archived ? (
                      <Badge variant="secondary">Archived</Badge>
                    ) : r.published ? (
                      <Badge variant="in">On website</Badge>
                    ) : (
                      <Badge variant="due">Hidden</Badge>
                    )}
                    {r.rx && <Badge>Rx</Badge>}
                    {r.offer && <Badge variant="outline">Offer</Badge>}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
