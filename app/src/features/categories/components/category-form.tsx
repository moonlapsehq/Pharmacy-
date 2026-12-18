'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SwitchRow } from '@/components/ui/switch-row';
import { useAction } from '@/hooks/use-action';
import { updateCategory } from '../actions';
import type { CategoryInput } from '../schema';

export function CategoryForm({ id, initial }: { id: string; initial: { name: string; nameNe: string | null; description: string | null; isActive: boolean; sort: number } }) {
  const [v, setV] = useState<CategoryInput>({ ...initial, nameNe: initial.nameNe ?? '', description: initial.description ?? '' });
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useAction();
  const set = <K extends keyof CategoryInput>(k: K, val: CategoryInput[K]) => setV((o) => ({ ...o, [k]: val }));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Details</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            run(() => updateCategory(id, v), { success: 'Saved.', onError: setError });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" value={v.name} maxLength={80} required onChange={(e) => set('name', e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="nameNe">Name in Nepali</Label>
              <Input id="nameNe" value={v.nameNe} maxLength={80} lang="ne" onChange={(e) => set('nameNe', e.target.value)} />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="description">Short description</Label>
            <Input id="description" value={v.description} maxLength={300} onChange={(e) => set('description', e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-[8rem_minmax(0,1fr)] sm:items-end">
            <div className="grid gap-2">
              <Label htmlFor="sort">Order</Label>
              <Input id="sort" type="number" min={0} max={999} value={v.sort} onChange={(e) => set('sort', Number(e.target.value) || 0)} />
            </div>
            <SwitchRow label="Show on the website" hint="Hidden categories and their products don't appear on the website" checked={v.isActive} onChange={(c) => set('isActive', c)} />
          </div>
          {error && (
            <p role="alert" className="text-sm font-medium text-red-600">
              {error}
            </p>
          )}
          <Button type="submit" className="justify-self-start" disabled={pending}>
            {pending ? 'Saving…' : 'Save changes'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
