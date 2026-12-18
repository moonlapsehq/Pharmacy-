'use client';
import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { useAction } from '@/hooks/use-action';
import { deleteCategory } from '../actions';

export function DeleteCategoryButton({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  const router = useRouter();

  return (
    <>
      <Button variant="outline" className="text-red-600" onClick={() => setOpen(true)}>
        <Trash2 /> Delete
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Delete ${name}?`}
        description="The category and its subcategories are deleted. Only an empty category can be deleted; the activity log keeps a record."
        confirmLabel="Delete category"
        destructive
        pending={pending}
        onConfirm={() =>
          run(() => deleteCategory(id), { success: 'Category deleted.', refresh: false, onSuccess: () => router.push('/categories') })
        }
      />
    </>
  );
}
