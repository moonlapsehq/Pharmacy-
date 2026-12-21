'use server';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db, t, withActor } from '@/db';
import { requireStaff } from '@/features/auth/dal';
import { startPhotoUpload, storePhoto } from '@/features/products/photo-store';
import { INVALID, fail, type ActionResult } from '@/lib/action';
import { remove } from '@/lib/storage';
import { BANNER_KIND, BANNER_LINK, BANNER_MIN, BANNER_SIZES, isBannerKind, isBannerSlot, type BannerKind } from './slides';

// Home banner photos, through the shared photo pipeline (photo-store.ts).

const b = t.bannerSlidesInJaimini;
const Key = z.uuid();
const files = (kind: BannerKind, path: string) => BANNER_SIZES[kind].map((s) => `${path}-${s}.webp`);
const columns = (kind: BannerKind, v: { path: string; width: number; height: number } | null) =>
  kind === 'wide'
    ? { widePath: v?.path ?? null, wideWidth: v?.width ?? null, wideHeight: v?.height ?? null }
    : { phonePath: v?.path ?? null, phoneWidth: v?.width ?? null, phoneHeight: v?.height ?? null };
const refresh = () => revalidatePath('/banner');

export async function startBannerUpload(slot: string, kind: string, file: { size: number; type: string }): Promise<ActionResult<{ url: string; key: string }>> {
  await requireStaff('banner.edit');
  if (!isBannerSlot(slot) || !isBannerKind(kind)) return INVALID;
  return startPhotoUpload('banner', file);
}

/** Stores the uploaded photo for one screen, replacing (and deleting) the one it had. */
export async function finishBannerUpload(slot: string, kind: string, key: string): Promise<ActionResult> {
  const me = await requireStaff('banner.edit');
  if (!isBannerSlot(slot) || !isBannerKind(kind) || !Key.safeParse(key).success) return INVALID;
  const path = `banner/${slot}-${kind}-${randomUUID()}`;
  const stored = await storePhoto('banner', key, path, BANNER_SIZES[kind]);
  if (!stored.ok) return stored;
  const min = BANNER_MIN[kind];
  if (stored.width < min.width || stored.height < min.height) {
    await remove('jaimini-products', files(kind, path)).catch(() => {});
    return fail(`This photo is ${stored.width} × ${stored.height} px. The ${kind === 'wide' ? 'computer' : 'phone'} photo needs at least ${min.width} × ${min.height} px (best: ${BANNER_KIND[kind].size}).`);
  }
  const old = await withActor(me, async (tx) => {
    const [row] = await tx.select().from(b).where(eq(b.slot, slot)).for('update');
    await tx.update(b).set(columns(kind, { path, width: stored.width, height: stored.height })).where(eq(b.slot, slot));
    return kind === 'wide' ? row?.widePath : row?.phonePath;
  });
  if (old) await remove('jaimini-products', files(kind, old)).catch(() => {});
  refresh();
  return { ok: true };
}

/** Takes a photo off a screen. Without its computer photo, the screen shows the website's own design again. */
export async function removeBannerPhoto(slot: string, kind: string): Promise<ActionResult> {
  const me = await requireStaff('banner.edit');
  if (!isBannerSlot(slot) || !isBannerKind(kind)) return INVALID;
  const old = await withActor(me, async (tx) => {
    const [row] = await tx.select().from(b).where(eq(b.slot, slot)).for('update');
    await tx.update(b).set(columns(kind, null)).where(eq(b.slot, slot));
    return kind === 'wide' ? row?.widePath : row?.phonePath;
  });
  if (old) await remove('jaimini-products', files(kind, old)).catch(() => {});
  refresh();
  return { ok: true };
}

const Details = z.object({
  alt: z.string().trim().min(3, 'Describe what the photo shows (at least 3 letters).').max(200, 'Keep the description under 200 letters.'),
  link: z.string().regex(BANNER_LINK, 'Choose where tapping the photo goes.'),
});

/** What the photo shows (read aloud to blind visitors, used by Google) and where tapping it goes. */
export async function saveBannerDetails(slot: string, input: { alt: string; link: string }): Promise<ActionResult> {
  const me = await requireStaff('banner.edit');
  if (!isBannerSlot(slot)) return INVALID;
  const v = Details.safeParse(input);
  if (!v.success) return fail(v.error.issues[0]?.message ?? 'Check the form and try again.');
  if (v.data.link.startsWith('product:')) {
    const p = t.productsInJaimini;
    const [found] = await db.select({ id: p.id }).from(p).where(eq(p.sku, v.data.link.slice('product:'.length)));
    if (!found) return fail('No product has that SKU. Check it on the Products page.');
  }
  await withActor(me, (tx) => tx.update(b).set({ alt: v.data.alt, link: v.data.link }).where(eq(b.slot, slot)));
  refresh();
  return { ok: true };
}
