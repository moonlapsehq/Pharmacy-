import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { CategoryWithSubs } from '../queries';

export function CategoryTable({ categories }: { categories: CategoryWithSubs[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16">Order</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Subcategories</TableHead>
            <TableHead className="text-right">Products</TableHead>
            <TableHead>Website</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {categories.map((c) => (
            <TableRow key={c.id}>
              <TableCell className="num text-sm text-muted-foreground">{c.sort}</TableCell>
              <TableCell>
                <Link href={`/categories/${c.id}`} className="font-semibold hover:text-brand-text hover:underline">
                  {c.name}
                </Link>
                {c.nameNe && (
                  <p lang="ne" className="text-xs text-muted-foreground">
                    {c.nameNe}
                  </p>
                )}
              </TableCell>
              <TableCell className="max-w-md text-sm text-ink-2">
                {c.subcategories.length ? (
                  <span className="line-clamp-2">{c.subcategories.map((s) => s.name).join(', ')}</span>
                ) : (
                  <span className="text-muted-foreground">None</span>
                )}
              </TableCell>
              <TableCell className="num text-right text-sm">
                <Link href={`/products?category=${c.id}`} className="hover:text-brand-text hover:underline">
                  {c.products}
                </Link>
              </TableCell>
              <TableCell>{c.isActive ? <Badge variant="in">Shown</Badge> : <Badge variant="secondary">Hidden</Badge>}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
