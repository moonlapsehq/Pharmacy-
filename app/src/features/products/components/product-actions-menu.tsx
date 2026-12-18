'use client';
import { Archive, ArchiveRestore, MoreHorizontal, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAction } from '@/hooks/use-action';
import { deleteProduct, setProductsState } from '../actions';

type Ask = 'archive' | 'delete' | null;

/** The product page's "More" menu: archive, restore, delete for good (owner, archived only). */
export function ProductActionsMenu({ id, name, archived, canDelete }: { id: string; name: string; archived: boolean; canDelete: boolean }) {
  const [ask, setAsk] = useState<Ask>(null);
  const { pending, run } = useAction();
  const router = useRouter();
  const close = () => setAsk(null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" aria-label="More actions" disabled={pending} />}>
          <MoreHorizontal /> More
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {archived ? (
            <DropdownMenuItem onClick={() => run(() => setProductsState([id], 'restore'), { success: 'Restored as a hidden draft.' })}>
              <ArchiveRestore /> Restore
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => setAsk('archive')}>
              <Archive /> Archive
            </DropdownMenuItem>
          )}
          {archived && canDelete && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => setAsk('delete')}>
                <Trash2 /> Delete for good
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={ask === 'archive'}
        onOpenChange={(o) => !o && close()}
        title={`Archive ${name}?`}
        description="It is hidden from the website and the product list. You can restore it later from Products → Archived."
        confirmLabel="Archive"
        pending={pending}
        onConfirm={() => run(() => setProductsState([id], 'archive'), { success: 'Archived and hidden from the website.', onSuccess: close })}
      />
      <ConfirmDialog
        open={ask === 'delete'}
        onOpenChange={(o) => !o && close()}
        title={`Delete ${name} for good?`}
        description="The product and its photos are deleted. This can't be undone; the activity log keeps a record."
        confirmLabel="Delete for good"
        destructive
        pending={pending}
        onConfirm={() => run(() => deleteProduct(id), { success: 'Deleted.', refresh: false, onSuccess: () => router.push('/products?status=archived') })}
      />
    </>
  );
}
