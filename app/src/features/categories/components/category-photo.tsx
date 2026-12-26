'use client';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_TYPES } from '@/features/products/photos';
import { useAction } from '@/hooks/use-action';
import { finishCategoryUpload, removeCategoryPhoto, startCategoryUpload } from '../photo-actions';

/** Uploads a category's photo. Throws an Error with a message for the person. */
export async function uploadCategoryPhoto(id: string, file: File) {
  // Quick checks for a friendly message; the server checks the real file again.
  if (!(PRODUCT_IMAGE_TYPES as readonly string[]).includes(file.type)) throw new Error('Use a JPG, PNG or WebP photo.');
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) throw new Error('The photo is bigger than 10 MB.');
  const start = await startCategoryUpload(id, { size: file.size, type: file.type });
  if (!start.ok) throw new Error(start.error);
  const put = await fetch(start.url, { method: 'PUT', headers: { 'content-type': file.type, 'x-upsert': 'false' }, body: file }).catch(() => null);
  if (!put?.ok) throw new Error('Upload failed. Check your internet and try again.');
  const done = await finishCategoryUpload(id, start.key);
  if (!done.ok) throw new Error(done.error);
}

export function CategoryPhoto({ id, name, url }: { id: string; name: string; url: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const { pending, run } = useAction();

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      await uploadCategoryPhoto(id, file);
      toast.success('Photo saved. The website changes at the next Publish changes.');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Photo</CardTitle>
        <CardDescription>Shown on the category tiles on the website. A square photo works best. JPG, PNG or WebP, up to 10 MB.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-4">
        <div className="grid size-28 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-muted">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={`${name} category photo`} className="size-full object-cover" />
          ) : (
            <ImagePlus className="size-7 text-muted-foreground" aria-hidden />
          )}
        </div>
        <div className="grid gap-2">
          {!url && <p className="max-w-xs text-sm text-muted-foreground">No photo yet. The website shows its own picture for this category, or its first product photo.</p>}
          <input
            ref={input}
            type="file"
            accept={PRODUCT_IMAGE_TYPES.join(',')}
            className="sr-only"
            aria-label={`${url ? 'Change' : 'Upload'} the ${name} photo`}
            onChange={(e) => {
              upload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant={url ? 'outline' : 'default'} disabled={pending} pending={uploading} onClick={() => input.current?.click()}>
              {!uploading && <ImagePlus />} {uploading ? 'Uploading…' : url ? 'Change photo' : 'Upload photo'}
            </Button>
            {url && (
              <Button type="button" size="sm" variant="ghost" className="text-out" disabled={uploading} pending={pending} onClick={() => run(() => removeCategoryPhoto(id), { success: 'Photo removed. The website changes at the next Publish changes.' })}>
                {!pending && <Trash2 />} Remove
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
