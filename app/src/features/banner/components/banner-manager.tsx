'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImagePlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAction } from '@/hooks/use-action';
import { fieldCls } from '@/lib/ui';
import { PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_TYPES } from '@/features/products/photos';
import { finishBannerUpload, removeBannerPhoto, saveBannerDetails, startBannerUpload } from '../actions';
import { BANNER_KIND, BANNER_PAGES, BANNER_SLOTS, type BannerKind, type BannerSlot } from '../slides';

type Photo = { src: string; src2x: string; width: number; height: number };
type Slide = { slot: BannerSlot; alt: string; link: string; wide: Photo | null; phone: Photo | null; updatedAt: string };
type Category = { slug: string; name: string };

export function BannerManager({ slides, categories }: { slides: Slide[]; categories: Category[] }) {
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      {slides.map((s) => (
        <SlideCard key={`${s.slot}-${s.updatedAt}`} n={BANNER_SLOTS.findIndex((x) => x.slot === s.slot) + 1} slide={s} categories={categories} />
      ))}
    </div>
  );
}

function SlideCard({ n, slide, categories }: { n: number; slide: Slide; categories: Category[] }) {
  const info = BANNER_SLOTS.find((x) => x.slot === slide.slot)!;
  const router = useRouter();
  const { pending, run } = useAction();
  const [uploading, setUploading] = useState<BannerKind | null>(null);
  const [removing, setRemoving] = useState<BannerKind | null>(null);
  const [alt, setAlt] = useState(slide.alt);
  const isProduct = slide.link.startsWith('product:');
  const [target, setTarget] = useState(isProduct ? 'product' : slide.link);
  const [sku, setSku] = useState(isProduct ? slide.link.slice('product:'.length) : '');
  const [error, setError] = useState<string | null>(null);
  const busy = pending || uploading !== null;
  const shows = slide.wide && slide.alt.trim() ? 'photo' : slide.wide ? 'needs-alt' : 'design';
  const known = target === '' || target === 'whatsapp' || target === 'product' || BANNER_PAGES.some(([v]) => v === target) || categories.some((c) => `/shop/?cat=${c.slug}` === target);

  async function upload(kind: BannerKind, file: File | undefined) {
    if (!file) return;
    // Quick checks for a friendly message; the server checks the real file again.
    if (!(PRODUCT_IMAGE_TYPES as readonly string[]).includes(file.type)) return void toast.error('Use a JPG, PNG or WebP photo.');
    if (file.size > PRODUCT_IMAGE_MAX_BYTES) return void toast.error('The photo is bigger than 10 MB.');
    setUploading(kind);
    try {
      const start = await startBannerUpload(slide.slot, kind, { size: file.size, type: file.type });
      if (!start.ok) throw new Error(start.error);
      const put = await fetch(start.url, { method: 'PUT', headers: { 'content-type': file.type, 'x-upsert': 'false' }, body: file }).catch(() => null);
      if (!put?.ok) throw new Error('Upload failed. Check your internet and try again.');
      const done = await finishBannerUpload(slide.slot, kind, start.key);
      if (!done.ok) throw new Error(done.error);
      toast.success(kind === 'wide' && !slide.alt.trim() ? 'Photo added. Now describe what it shows and save.' : 'Photo added. The website changes at the next Publish changes.');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploading(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">
            Screen {n} · {info.label}
          </CardTitle>
          {shows === 'photo' && <Badge variant="in">Shows your photo</Badge>}
          {shows === 'needs-alt' && <Badge variant="due">Describe the photo to show it</Badge>}
          {shows === 'design' && <Badge variant="secondary">Shows our design</Badge>}
        </div>
        <CardDescription>{shows === 'design' ? `Our design: ${info.design}` : 'Your photo replaces our design on this screen. Remove the computer photo to bring the design back.'}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {slide.wide && (
          <div className="flex items-end gap-3">
            <figure className="relative min-w-0 flex-1 overflow-hidden rounded-xl bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element -- already resized WebP from storage */}
              <img src={slide.wide.src} alt="" className="aspect-[12/5] w-full object-cover" />
              {/* What a tablet shows of the wide photo (its banner is about 1.6 : 1). */}
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-1 left-[18%] right-[18%] rounded-md border-2 border-dashed border-white/90 shadow-[0_0_0_1px_rgb(0_0_0/0.25)]" />
              <figcaption className="sr-only">Computer photo. The dashed box is the part a tablet shows.</figcaption>
            </figure>
            {slide.phone && (
              // eslint-disable-next-line @next/next/no-img-element -- already resized WebP from storage
              <img src={slide.phone.src} alt="Phone photo" className="aspect-[27/32] w-20 shrink-0 rounded-lg bg-muted object-cover" />
            )}
          </div>
        )}
        {slide.wide && <p className="-mt-3 text-xs text-muted-foreground">Keep words and prices inside the dashed box: tablets cut off the sides. {slide.phone ? '' : 'Phones show only the middle third, unless you add a phone photo.'}</p>}

        <div className="grid gap-3 sm:grid-cols-2">
          {(['wide', 'phone'] as const).map((kind) => (
            <PhotoField
              key={kind}
              kind={kind}
              id={`${slide.slot}-${kind}`}
              has={!!slide[kind]}
              disabled={busy || (kind === 'phone' && !slide.wide)}
              uploading={uploading === kind}
              onFile={(f) => upload(kind, f)}
              onRemove={() => setRemoving(kind)}
            />
          ))}
        </div>

        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            const link = target === 'product' ? `product:${sku.trim()}` : target;
            run(() => saveBannerDetails(slide.slot, { alt, link }), { success: 'Saved. The website changes at the next Publish changes.', onError: setError });
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor={`${slide.slot}-alt`}>What the photo shows</Label>
            <Input id={`${slide.slot}-alt`} value={alt} maxLength={200} onChange={(e) => setAlt(e.target.value)} placeholder="Say what is in the photo, including any price or offer on it" aria-describedby={`${slide.slot}-alt-hint`} />
            <p id={`${slide.slot}-alt-hint`} className="text-xs text-muted-foreground">
              Read aloud to blind visitors and read by Google. Needed before the photo can show.
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] sm:items-end">
            <div className="grid gap-2">
              <Label htmlFor={`${slide.slot}-link`}>Tapping the photo opens</Label>
              <select id={`${slide.slot}-link`} value={target} onChange={(e) => setTarget(e.target.value)} className={`${fieldCls} h-10 w-full`}>
                <option value="">Nothing (just a picture)</option>
                {!known && <option value={target}>{target}</option>}
                <optgroup label="Pages">
                  {BANNER_PAGES.map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </optgroup>
                {categories.length > 0 && (
                  <optgroup label="A category">
                    {categories.map((c) => (
                      <option key={c.slug} value={`/shop/?cat=${c.slug}`}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Other">
                  <option value="product">One product (by SKU)</option>
                  <option value="whatsapp">WhatsApp chat with the pharmacy</option>
                </optgroup>
              </select>
            </div>
            {target === 'product' && (
              <div className="grid gap-2">
                <Label htmlFor={`${slide.slot}-sku`}>Product SKU</Label>
                <Input id={`${slide.slot}-sku`} value={sku} maxLength={40} onChange={(e) => setSku(e.target.value)} placeholder="e.g. NEB-PORTABLE-01" />
              </div>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-out">
              {error}
            </p>
          )}
          <div>
            <Button type="submit" pending={pending} disabled={uploading !== null}>
              Save
            </Button>
          </div>
        </form>
      </CardContent>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={removing === 'wide' ? 'Remove the computer photo?' : 'Remove the phone photo?'}
        description={removing === 'wide' ? `Screen ${n} goes back to our design at the next Publish changes.` : 'Phones will show the middle of the computer photo instead.'}
        confirmLabel="Remove photo"
        destructive
        pending={pending}
        onConfirm={() => {
          const kind = removing!;
          run(() => removeBannerPhoto(slide.slot, kind), { success: 'Photo removed.', onSuccess: () => setRemoving(null) });
        }}
      />
    </Card>
  );
}

function PhotoField({
  kind,
  id,
  has,
  disabled,
  uploading,
  onFile,
  onRemove,
}: {
  kind: BannerKind;
  id: string;
  has: boolean;
  disabled: boolean;
  uploading: boolean;
  onFile: (f: File | undefined) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="grid content-start gap-2 rounded-xl border border-border p-3">
      <p className="text-sm font-medium">{BANNER_KIND[kind].label}</p>
      <p className="text-xs text-muted-foreground">Best {BANNER_KIND[kind].size}. JPG, PNG or WebP, up to 10 MB.</p>
      <input
        ref={input}
        id={id}
        type="file"
        accept={PRODUCT_IMAGE_TYPES.join(',')}
        className="sr-only"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant={has ? 'outline' : 'default'} disabled={disabled} pending={uploading} onClick={() => input.current?.click()}>
          {!uploading && <ImagePlus />} {uploading ? 'Uploading…' : has ? 'Replace' : 'Upload'}
        </Button>
        {has && (
          <Button type="button" size="sm" variant="ghost" className="text-out" disabled={disabled} onClick={onRemove}>
            <Trash2 /> Remove
          </Button>
        )}
      </div>
    </div>
  );
}
