'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SwitchRow } from '@/components/ui/switch-row';
import { addSubcategory, deleteSubcategory, renameSubcategory, updateCategory } from './actions';

type Category = {
  id: string;
  slug: string;
  name: string;
  nameNe: string | null;
  description: string | null;
  isActive: boolean;
  sort: number;
  products: number;
  subcategories: { id: string; name: string }[];
};

export function CategoryCard({ category: c }: { category: Category }) {
  const [v, setV] = useState({ name: c.name, nameNe: c.nameNe ?? '', description: c.description ?? '', isActive: c.isActive, sort: c.sort });
  const [newSub, setNewSub] = useState('');
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done?: string, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error ?? 'Something went wrong.');
      if (done) toast.success(done);
      after?.();
      router.refresh();
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{c.name}</CardTitle>
        <CardDescription>
          {c.products} {c.products === 1 ? 'product' : 'products'} · /{c.slug}
          {!c.isActive && ' · Hidden on the website'}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => updateCategory(c.id, v), 'Saved.');
          }}
        >
          <div className="grid gap-3 sm:grid-cols-[2fr_2fr_1fr]">
            <div className="grid gap-2">
              <Label htmlFor={`n-${c.id}`}>Name</Label>
              <Input id={`n-${c.id}`} value={v.name} maxLength={80} required onChange={(e) => setV({ ...v, name: e.target.value })} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`ne-${c.id}`}>Name in Nepali</Label>
              <Input id={`ne-${c.id}`} value={v.nameNe} maxLength={80} lang="ne" onChange={(e) => setV({ ...v, nameNe: e.target.value })} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`s-${c.id}`}>Order</Label>
              <Input id={`s-${c.id}`} type="number" min={0} max={999} value={v.sort} onChange={(e) => setV({ ...v, sort: Number(e.target.value) || 0 })} />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`d-${c.id}`}>Short description</Label>
            <Input id={`d-${c.id}`} value={v.description} maxLength={300} onChange={(e) => setV({ ...v, description: e.target.value })} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-64 flex-1 sm:max-w-sm">
              <SwitchRow label="Show on the website" checked={v.isActive} onChange={(c) => setV({ ...v, isActive: c })} />
            </div>
            <Button type="submit" size="sm" disabled={pending}>
              Save
            </Button>
          </div>
        </form>

        <div className="grid gap-2 border-t pt-4">
          <h3 className="text-sm font-semibold">Subcategories</h3>
          {c.subcategories.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
          <ul className="grid gap-2">
            {c.subcategories.map((s) => (
              <SubRow key={s.id} sub={s} disabled={pending} onRename={(name) => run(() => renameSubcategory(s.id, name), 'Renamed.')} onDelete={() => run(() => deleteSubcategory(s.id), 'Removed.')} />
            ))}
          </ul>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => addSubcategory(c.id, newSub), 'Added.', () => setNewSub(''));
            }}
          >
            <Input aria-label={`New subcategory in ${c.name}`} placeholder="New subcategory" value={newSub} maxLength={80} required onChange={(e) => setNewSub(e.target.value)} />
            <Button type="submit" size="sm" variant="outline" disabled={pending}>
              Add
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}

function SubRow({ sub, disabled, onRename, onDelete }: { sub: { id: string; name: string }; disabled: boolean; onRename: (n: string) => void; onDelete: () => void }) {
  const [name, setName] = useState(sub.name);
  return (
    <li className="flex gap-2">
      <Input aria-label="Subcategory name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      <Button size="sm" variant="outline" disabled={disabled || name.trim() === sub.name || !name.trim()} onClick={() => onRename(name)}>
        Rename
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="text-red-600"
        disabled={disabled}
        onClick={() => {
          if (window.confirm(`Remove "${sub.name}"? Its products stay in the category.`)) onDelete();
        }}
      >
        Remove
      </Button>
    </li>
  );
}
