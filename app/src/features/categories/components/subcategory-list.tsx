'use client';
import Link from 'next/link';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAction } from '@/hooks/use-action';
import { plural } from '@/lib/format';
import { addSubcategory, deleteSubcategory, renameSubcategory } from '../actions';

type Sub = { id: string; name: string; products: number };

export function SubcategoryList({ categoryId, categoryName, subcategories }: { categoryId: string; categoryName: string; subcategories: Sub[] }) {
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [removing, setRemoving] = useState<Sub | null>(null);
  const { pending, run } = useAction();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Subcategories</CardTitle>
        <CardDescription>The filters inside {categoryName} on the website.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {subcategories.length === 0 ? (
          <p className="text-sm text-muted-foreground">None yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {subcategories.map((s) =>
              editing?.id === s.id ? (
                <li key={s.id}>
                  <form
                    className="flex items-center gap-2 px-3 py-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      run(() => renameSubcategory(s.id, editing.name), { success: 'Renamed.', onSuccess: () => setEditing(null) });
                    }}
                  >
                    <Input aria-label="Subcategory name" autoFocus value={editing.name} maxLength={80} required onChange={(e) => setEditing({ id: s.id, name: e.target.value })} />
                    <Button type="submit" size="sm" disabled={pending || !editing.name.trim() || editing.name.trim() === s.name} aria-label="Save name">
                      <Check />
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)} aria-label="Cancel">
                      <X />
                    </Button>
                  </form>
                </li>
              ) : (
                <li key={s.id} className="flex items-center gap-2 px-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium" title={s.name}>{s.name}</span>
                    <Link href={`/products?category=${categoryId}&sub=${s.id}`} className="block text-xs text-muted-foreground hover:text-brand-text hover:underline">
                      {plural(s.products, 'product')}
                    </Link>
                  </span>
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => setEditing({ id: s.id, name: s.name })} aria-label={`Rename ${s.name}`}>
                    <Pencil />
                  </Button>
                  <Button size="sm" variant="ghost" className="text-red-600" disabled={pending} onClick={() => setRemoving(s)} aria-label={`Remove ${s.name}`}>
                    <Trash2 />
                  </Button>
                </li>
              )
            )}
          </ul>
        )}

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => addSubcategory(categoryId, newName), { success: 'Added.', onSuccess: () => setNewName('') });
          }}
        >
          <Input aria-label={`New subcategory in ${categoryName}`} placeholder="New subcategory" value={newName} maxLength={80} required onChange={(e) => setNewName(e.target.value)} />
          <Button type="submit" variant="outline" pending={pending}>
            Add
          </Button>
        </form>
      </CardContent>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove "${removing?.name}"?`}
        description={removing?.products ? `Its ${plural(removing.products, 'product')} stay in ${categoryName}, without a subcategory.` : 'No products use it.'}
        confirmLabel="Remove"
        destructive
        pending={pending}
        onConfirm={() => removing && run(() => deleteSubcategory(removing.id), { success: 'Removed.', onSuccess: () => setRemoving(null) })}
      />
    </Card>
  );
}
