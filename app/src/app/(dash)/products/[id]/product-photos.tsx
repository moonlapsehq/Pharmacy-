'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { MAX_IMAGES_PER_PRODUCT, PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_TYPES } from '@/lib/product-images';
import { deleteImage, finishImageUpload, makeMainImage, startImageUpload } from '../actions';

export function ProductPhotos({ productId, images }: { productId: string; images: { id: string; url: string }[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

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
    setBusy('upload');
    for (const f of Array.from(files)) {
      try {
        await uploadOne(f);
      } catch (e) {
        toast.error((e as Error).message);
      }
    }
    if (input.current) input.current.value = '';
    setBusy(null);
    router.refresh();
  }

  async function act(id: string, fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(id);
    const r = await fn();
    setBusy(null);
    if (!r.ok) toast.error(r.error ?? 'Something went wrong.');
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Photos</CardTitle>
        <CardDescription>
          JPG, PNG or WebP, up to 10 MB each, at most {MAX_IMAGES_PER_PRODUCT}. The first photo shows on the product card. Photos are resized and cleaned automatically.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {images.length > 0 && (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
            {images.map((im, i) => (
              <li key={im.id} className="grid gap-2 rounded-xl border border-border bg-surface-raised p-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- already resized WebP from storage */}
                <img src={im.url} alt="" className="aspect-square w-full rounded-lg bg-white object-contain" />
                {i === 0 ? (
                  <span className="text-center text-xs font-semibold text-in">Main photo</span>
                ) : (
                  <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act(im.id, () => makeMainImage(im.id))}>
                    Make main
                  </Button>
                )}
                <Button size="sm" variant="ghost" className="text-red-600" disabled={!!busy} onClick={() => act(im.id, () => deleteImage(im.id))}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
        {images.length < MAX_IMAGES_PER_PRODUCT && (
          <div>
            <input ref={input} id="photos" type="file" accept={PRODUCT_IMAGE_TYPES.join(',')} multiple className="sr-only" onChange={(e) => onFiles(e.target.files)} />
            <Button type="button" variant="outline" disabled={!!busy} onClick={() => input.current?.click()}>
              {busy === 'upload' ? 'Uploading…' : 'Add photos'}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
