'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ImagePlus } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { useAction } from '@/hooks/use-action';
import { deleteImage, finishImageUpload, makeMainImage, startImageUpload } from '../photo-actions';
import { MAX_IMAGES_PER_PRODUCT, PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_TYPES } from '../photos';

export function ProductPhotos({ productId, images }: { productId: string; images: { id: string; url: string }[] }) {
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { pending, run } = useAction();
  const busy = uploading || pending;

  async function uploadOne(file: File) {
    // Quick checks for a friendly message; the server checks the real file again.
    if (!(PRODUCT_IMAGE_TYPES as readonly string[]).includes(file.type)) throw new Error(`${file.name}: use a JPG, PNG or WebP photo.`);
    if (file.size > PRODUCT_IMAGE_MAX_BYTES) throw new Error(`${file.name}: bigger than 10 MB.`);
    const start = await startImageUpload(productId, { size: file.size, type: file.type });
    if (!start.ok) throw new Error(start.error);
    const put = await fetch(start.url, { method: 'PUT', headers: { 'content-type': file.type, 'x-upsert': 'false' }, body: file });
    if (!put.ok) throw new Error(`${file.name}: upload failed.`);
    const done = await finishImageUpload(productId, start.key);
    if (!done.ok) throw new Error(`${file.name}: ${done.error}`);
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    for (const f of Array.from(files)) {
      try {
        await uploadOne(f);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Upload failed.');
      }
    }
    if (input.current) input.current.value = '';
    setUploading(false);
    router.refresh();
  }

  const room = images.length < MAX_IMAGES_PER_PRODUCT;
  const addButton = room && (
    <>
      <input ref={input} id="photos" type="file" accept={PRODUCT_IMAGE_TYPES.join(',')} multiple className="sr-only" onChange={(e) => onFiles(e.target.files)} />
      <Button type="button" variant={images.length ? 'outline' : 'default'} disabled={busy} onClick={() => input.current?.click()}>
        <ImagePlus /> {uploading ? 'Uploading…' : 'Add photos'}
      </Button>
    </>
  );

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          JPG, PNG or WebP, up to 10 MB each, at most {MAX_IMAGES_PER_PRODUCT}. The main photo shows on the product card. Photos are resized and cleaned (camera and location data removed) automatically.
        </p>
        {images.length > 0 && addButton}
      </div>

      {images.length === 0 ? (
        <EmptyState title="No photos yet" description="Products with a photo sell better. The website shows a plain tile until you add one." action={addButton || undefined} />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {images.map((im, i) => (
            <li key={im.id} className="grid gap-2 rounded-xl border border-border bg-card p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- already resized WebP from storage */}
              <img src={im.url} alt="" className="aspect-square w-full rounded-lg bg-white object-contain" />
              {i === 0 ? (
                <span className="py-1.5 text-center text-xs font-semibold text-in">Main photo</span>
              ) : (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => makeMainImage(im.id), { success: 'Main photo changed.' })}>
                  Make main
                </Button>
              )}
              <Button size="sm" variant="ghost" className="text-red-600" disabled={busy} onClick={() => setRemoving(im.id)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}

      {/* Photos save the moment they upload, so Done only moves on (not while one is still uploading). */}
      <div className="flex justify-end border-t border-border pt-4">
        <Button type="button" variant={images.length ? 'default' : 'outline'} disabled={busy} onClick={() => router.push('/products')}>
          <Check /> Done
        </Button>
      </div>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove this photo?"
        description="It is deleted from the dashboard and, after the next publish, from the website."
        confirmLabel="Remove photo"
        destructive
        pending={pending}
        onConfirm={() => removing && run(() => deleteImage(removing), { success: 'Photo removed.', onSuccess: () => setRemoving(null) })}
      />
    </section>
  );
}
