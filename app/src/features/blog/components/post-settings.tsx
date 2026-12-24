'use client';
import { ImagePlus, Lock, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { productImageUrl } from '@/features/products/photos';
import { fieldCls } from '@/lib/ui';
import { cleanLabels } from '../schema';
import { RelatedProduct, type PickerCatalog } from './related-product';
import { uploadBlogPhoto } from './upload-photo';

export type { PickerCatalog };

export type Settings = { coverPath: string | null; coverAlt: string; productId: string | null; labels: string; excerpt: string; slug: string };

/** The right-hand column: cover photo, related product, labels, search description and web address. */
export function PostSettings({
  postId,
  supabaseUrl,
  value,
  catalog,
  onChange,
  disabled,
  slugLocked,
}: {
  postId: string;
  supabaseUrl: string;
  value: Settings;
  catalog: PickerCatalog;
  onChange: (patch: Partial<Settings>) => void;
  disabled: boolean;
  slugLocked: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const labels = cleanLabels(value.labels.split(','));

  async function onCover(f: File | undefined) {
    if (!f) return;
    setUploading(true);
    try {
      const photo = await uploadBlogPhoto(postId, f);
      onChange({ coverPath: photo.path });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (file.current) file.current.value = '';
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cover photo</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          {value.coverPath ? (
            <div className="relative overflow-hidden rounded-lg border border-border">
              {/* eslint-disable-next-line @next/next/no-img-element -- storage URL, already resized */}
              <img src={productImageUrl(supabaseUrl, value.coverPath, 600)} alt="" className="aspect-[1.91/1] w-full object-cover" />
              {!disabled && (
                <Button type="button" size="icon-sm" variant="outline" aria-label="Remove cover photo" className="absolute top-2 right-2 bg-card" onClick={() => onChange({ coverPath: null })}>
                  <X />
                </Button>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Shown on the blog page, at the top of the post and when it&apos;s shared on Facebook or WhatsApp.</p>
          )}
          {!disabled && (
            <>
              <Button type="button" variant="outline" disabled={uploading} onClick={() => file.current?.click()}>
                <ImagePlus /> {uploading ? 'Uploading…' : value.coverPath ? 'Change cover photo' : 'Add cover photo'}
              </Button>
              <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden data-testid="cover-input" onChange={(e) => onCover(e.target.files?.[0])} />
            </>
          )}
          {value.coverPath && (
            <div className="grid gap-2">
              <Label htmlFor="coverAlt">What the photo shows</Label>
              <Input id="coverAlt" value={value.coverAlt} maxLength={200} disabled={disabled} onChange={(e) => onChange({ coverAlt: e.target.value })} />
            </div>
          )}
        </CardContent>
      </Card>

      <RelatedProduct catalog={catalog} value={value.productId} disabled={disabled} onChange={(productId) => onChange({ productId })} />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Labels and search</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="labels">Labels</Label>
            <Input id="labels" value={value.labels} disabled={disabled} placeholder="Skin care, Winter" onChange={(e) => onChange({ labels: e.target.value })} />
            <p className="text-xs text-muted-foreground">Separate with commas. Readers can filter the blog by label.</p>
            {labels.length > 0 && (
              <span className="flex flex-wrap gap-1">
                {labels.map((l) => (
                  <span key={l} className="rounded-full bg-brand-surface px-2 py-0.5 text-xs font-medium text-brand-text">
                    {l}
                  </span>
                ))}
              </span>
            )}
          </div>
          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="excerpt">Search description</Label>
              <span className="num text-xs text-muted-foreground" aria-live="polite">
                {value.excerpt.length} / 160
              </span>
            </div>
            <textarea id="excerpt" value={value.excerpt} maxLength={160} rows={3} disabled={disabled} className={`${fieldCls} py-2`} onChange={(e) => onChange({ excerpt: e.target.value })} />
            <p className="text-xs text-muted-foreground">Shown under the title in Google and in share previews. One or two sentences.</p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="slug">Web address</Label>
            <div className="flex items-center gap-1 text-sm">
              <span className="shrink-0 text-muted-foreground">/blog/</span>
              <Input id="slug" value={value.slug} maxLength={80} disabled={disabled || slugLocked} onChange={(e) => onChange({ slug: e.target.value })} />
            </div>
            {slugLocked && (
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Lock size={12} /> Locked since the post was first published, so shared links keep working.
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </>
  );
}
