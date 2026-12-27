import 'server-only';
import { env } from '@/lib/env';
import { list, remove } from '@/lib/storage';
import { productImageUrl } from './photos';
import { isDescPhotoOf, photoUrls } from './rich-text';

// Photos inside a product's Description live in jaimini-products/<product>/desc/<photo>-(600|1200).webp.
// The saved text holds the 1200 address on its own line ("![what it shows](address)").

export const descPhotoPath = (productId: string, photoId: string) => `${productId}/desc/${photoId}`;
export const descPhotoUrl = (path: string) => productImageUrl(env.SUPABASE_URL, path, 1200);
const pathOf = (url: string) => url.slice(`${env.SUPABASE_URL}/storage/v1/object/public/jaimini-products/`.length, -'-1200.webp'.length);

/** Why a text's photos can't be saved, or null. Only this product's own uploads, and none in Highlights. */
export function descPhotoProblem(productId: string | null, shortDesc: string, usage: string) {
  if (photoUrls(usage).length) return 'Highlights can’t have photos. Put photos in the Description.';
  const urls = photoUrls(shortDesc);
  if (!urls.length) return null;
  if (!productId) return 'Save the product first, then add photos to its description.';
  const ok = (u: string) => u.startsWith(`${env.SUPABASE_URL}/storage/v1/object/public/`) && isDescPhotoOf(u, productId);
  return urls.every(ok) ? null : 'A photo in the description is not one uploaded for this product. Remove it and upload it again.';
}

/** After a save: deletes the photo files the old text had and the new one doesn't. */
export async function dropRemovedDescPhotos(oldText: string, newText: string) {
  const kept = new Set(photoUrls(newText));
  const gone = photoUrls(oldText).filter((u) => !kept.has(u)).map(pathOf);
  if (gone.length) await remove('jaimini-products', gone.flatMap((p) => [`${p}-600.webp`, `${p}-1200.webp`])).catch(() => {});
}

/** After deleting a product: every file in its description folder, uploads never saved included. */
export async function dropAllDescPhotos(productId: string) {
  const files = await list('jaimini-products', `${productId}/desc`).catch(() => []);
  if (files.length) await remove('jaimini-products', files).catch(() => {});
}
