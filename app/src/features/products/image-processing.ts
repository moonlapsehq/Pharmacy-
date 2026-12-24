import 'server-only';
import sharp from 'sharp';
import { PRODUCT_IMAGE_SIZES } from './photos';

sharp.cache(false);
sharp.concurrency(1);

/** Real file type from the first bytes. The file name and the browser's claim are ignored. */
export function sniff(buf: Buffer): 'jpeg' | 'png' | 'webp' | 'pdf' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (buf.toString('latin1', 0, 5) === '%PDF-') return 'pdf';
  return null;
}

export class BadImage extends Error {}

/**
 * Decodes the photo (with a pixel limit against "decompression bomb" files), turns it upright,
 * and re-encodes it as WebP at each size. Re-encoding drops anything hidden in the file and all
 * metadata (EXIF, GPS location).
 */
export async function makeProductImages(buf: Buffer, sizes: readonly number[] = PRODUCT_IMAGE_SIZES) {
  const kind = sniff(buf);
  if (kind !== 'jpeg' && kind !== 'png' && kind !== 'webp') throw new BadImage('Only JPG, PNG or WebP photos can be used.');
  const input = () => sharp(buf, { limitInputPixels: 50_000_000, failOn: 'error', animated: false });
  let meta;
  try {
    meta = await input().metadata();
  } catch {
    throw new BadImage('This photo file is damaged or not a real image.');
  }
  if (!meta.width || !meta.height || meta.width < 200 || meta.height < 200) throw new BadImage('The photo is too small. Use one at least 200 × 200 pixels.');
  const out: Record<number, { data: Buffer; width: number; height: number }> = {};
  for (const size of sizes) {
    const { data, info } = await input()
      .rotate()
      .resize(size, size, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    out[size] = { data, width: info.width, height: info.height };
  }
  return out;
}

/**
 * A prescription photo, kept readable: upright, at most 2400 px on its long side, re-encoded as
 * WebP so hidden content and metadata (EXIF, GPS location) are dropped.
 */
export async function makeDocumentImage(buf: Buffer) {
  const kind = sniff(buf);
  if (kind !== 'jpeg' && kind !== 'png' && kind !== 'webp') throw new BadImage('Only JPG or PNG photos can be used.');
  try {
    const { data, info } = await sharp(buf, { limitInputPixels: 50_000_000, failOn: 'error', animated: false })
      .rotate()
      .resize(2400, 2400, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch {
    throw new BadImage('This photo file is damaged or not a real image.');
  }
}
