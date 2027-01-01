import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState } from '@/components/empty-state';
import type { CategoryWithSubs } from '../queries';

export function CategoryTable({ categories, standardPct }: { categories: CategoryWithSubs[]; standardPct: number }) {
  if (!categories.length) return <EmptyState title="No categories found" description="Change the search, or add a category." />;
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16">Order</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Subcategories</TableHead>
            <TableHead className="text-right">Products</TableHead>
            <TableHead className="text-right">Member</TableHead>
            <TableHead>Website</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {categories.map((c) => (
            <TableRow key={c.id}>
              <TableCell className="num text-sm text-muted-foreground">{c.sort}</TableCell>
              <TableCell fill className="md:w-2/5">
                <Link href={`/categories/${c.id}`} title={c.name} className="line-clamp-2 font-semibold hover:text-brand-text hover:underline">
                  {c.name}
                </Link>
                {c.nameNe && (
                  <p lang="ne" className="truncate text-xs text-muted-foreground">
                    {c.nameNe}
                  </p>
                )}
              </TableCell>
              <TableCell fill className="text-sm text-ink-2 md:w-3/5">
                {c.subcategories.length ? (
                  <span className="line-clamp-2" title={c.subcategories.map((s) => s.name).join(', ')}>{c.subcategories.map((s) => s.name).join(', ')}</span>
                ) : (
                  <span className="text-muted-foreground">None</span>
                )}
              </TableCell>
              <TableCell className="num text-right text-sm">
                <Link href={`/products?category=${c.id}`} className="hover:text-brand-text hover:underline">
                  {c.products}
                </Link>
              </TableCell>
              <TableCell className="num text-right text-sm whitespace-nowrap">
                {c.memberDiscountPct !== null ? `${Number(c.memberDiscountPct)}%` : <span className="text-muted-foreground">{standardPct}% standard</span>}
              </TableCell>
              <TableCell>{c.isActive ? <Badge variant="in">Shown</Badge> : <Badge variant="secondary">Hidden</Badge>}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
