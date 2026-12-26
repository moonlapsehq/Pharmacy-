import 'server-only';
import { randomUUID } from 'node:crypto';
import { download, remove, signedUploadUrl, TooLarge, upload } from '@/lib/storage';
import { BadImage, makeProductImages } from './image-processing';
import { PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_SIZES, PRODUCT_IMAGE_TYPES } from './photos';

// The one photo pipeline, for product and blog photos alike: the browser uploads straight to the
// private "incoming" bucket, then the server checks the real file, makes clean WebP copies for the
// website and deletes the raw upload.

type Area = 'products' | 'blog' | 'banner' | 'categories';
const TOO_BIG = 'The photo is bigger than 10 MB.';

/** Checks the file the browser says it will send, and returns where to send it. */
export async function startPhotoUpload(area: Area, file: { size: number; type: string }) {
  if (!(PRODUCT_IMAGE_TYPES as readonly string[]).includes(file.type)) return { ok: false as const, error: 'Use a JPG, PNG or WebP photo.' };
  if (!Number.isInteger(file.size) || file.size <= 0) return { ok: false as const, error: 'Invalid request.' };
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) return { ok: false as const, error: TOO_BIG };
  const key = randomUUID();
  return { ok: true as const, key, url: await signedUploadUrl('jaimini-incoming', `${area}/${key}`) };
}

/**
 * Turns the uploaded file into `<path>-<size>.webp` for each size (products and blog: 600 and 1200).
 * Returns the largest copy's real size. The raw upload is always deleted.
 */
export async function storePhoto(area: Area, key: string, path: string, sizes: readonly number[] = PRODUCT_IMAGE_SIZES) {
  const incoming = `${area}/${key}`;
  try {
    const out = await makeProductImages(await download('jaimini-incoming', incoming, PRODUCT_IMAGE_MAX_BYTES), sizes);
    for (const size of sizes) await upload('jaimini-products', `${path}-${size}.webp`, out[size].data, 'image/webp');
    const largest = out[Math.max(...sizes)];
    return { ok: true as const, width: largest.width, height: largest.height };
  } catch (e) {
    if (e instanceof BadImage) return { ok: false as const, error: e.message };
    if (e instanceof TooLarge) return { ok: false as const, error: TOO_BIG };
    throw e;
  } finally {
    await remove('jaimini-incoming', [incoming]).catch(() => {}); // never keep raw uploads
  }
}
