'use client';
import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAction } from '@/hooks/use-action';
import { addCategory } from '../actions';

export function AddCategoryButton() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useAction();
  const router = useRouter();

  return (
    <>
      <Button onClick={() => (setError(null), setOpen(true))}>
        <Plus /> Add category
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add category</DialogTitle>
            <DialogDescription>It starts hidden. Add its description and subcategories, then turn on “Show on website”.</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              const name = String(new FormData(e.currentTarget).get('name'));
              run(() => addCategory(name), { success: 'Category added.', refresh: false, onError: setError, onSuccess: (r) => router.push(`/categories/${r.id}`) });
            }}
          >
            <div className="grid gap-2">
              <Label htmlFor="category-name">Name</Label>
              <Input id="category-name" name="name" required maxLength={80} autoComplete="off" placeholder="e.g. Baby Care" />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {pending ? 'Adding…' : 'Add category'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
