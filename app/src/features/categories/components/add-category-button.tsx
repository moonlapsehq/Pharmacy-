'use client';
import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PRODUCT_IMAGE_TYPES } from '@/features/products/photos';
import { useAction } from '@/hooks/use-action';
import { addCategory } from '../actions';
import { uploadCategoryPhoto } from './category-photo';

export function AddCategoryButton() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhotoFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const { pending, run } = useAction();
  const router = useRouter();
  const setPhoto = (file: File | null) => {
    if (preview) URL.revokeObjectURL(preview);
    setPhotoFile(file);
    setPreview(file ? URL.createObjectURL(file) : null);
  };

  // The photo goes up after the category exists; if it fails, the category is kept and the photo can be added on its page.
  async function afterAdd(id: string) {
    if (photo) {
      setUploading(true);
      try {
        await uploadCategoryPhoto(id, photo);
      } catch (e) {
        toast.error(`Category added, but the photo did not upload: ${e instanceof Error ? e.message : 'try again on its page.'}`);
      }
      setUploading(false);
    }
    router.push(`/categories/${id}`);
  }

  return (
    <>
      <Button onClick={() => (setError(null), setPhoto(null), setOpen(true))}>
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
              run(() => addCategory(name), { success: 'Category added.', refresh: false, onError: setError, onSuccess: (r) => afterAdd(r.id) });
            }}
          >
            <div className="grid gap-2">
              <Label htmlFor="category-name">Name</Label>
              <Input id="category-name" name="name" required maxLength={80} autoComplete="off" placeholder="e.g. Baby Care" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="category-photo">Photo (optional)</Label>
              <div className="flex items-center gap-3">
                {preview && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview} alt="" className="size-16 shrink-0 rounded-lg border border-border object-cover" />
                )}
                <Input id="category-photo" type="file" accept={PRODUCT_IMAGE_TYPES.join(',')} onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
              </div>
              <p className="text-xs text-muted-foreground">A square photo works best. JPG, PNG or WebP, up to 10 MB. You can change it later.</p>
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="submit" pending={pending || uploading}>
                {uploading ? 'Uploading photo…' : pending ? 'Adding…' : 'Add category'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
