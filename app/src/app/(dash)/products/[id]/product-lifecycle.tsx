'use client';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { deleteProduct, setProductsState } from '../actions';

export function ProductLifecycle({ id, archived, canDelete }: { id: string; archived: boolean; canDelete: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string, to?: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error ?? 'Something went wrong.');
      toast.success(done);
      if (to) router.push(to);
      else router.refresh();
    });

  return (
    <div className="flex flex-wrap gap-2 border-t pt-5">
      {archived ? (
        <>
          <Button variant="outline" disabled={pending} onClick={() => go(() => setProductsState([id], 'restore'), 'Restored as a hidden draft.')}>
            Restore
          </Button>
          {canDelete && (
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => {
                if (window.confirm('Delete this product and its photos for good?')) go(() => deleteProduct(id), 'Deleted.', '/products?status=archived');
              }}
            >
              Delete for good
            </Button>
          )}
        </>
      ) : (
        <Button variant="outline" disabled={pending} onClick={() => go(() => setProductsState([id], 'archive'), 'Archived and hidden from the website.')}>
          Archive
        </Button>
      )}
    </div>
  );
}
