import { PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_TYPES } from '@/features/products/photos';
import { finishBlogUpload, startBlogUpload } from '../photo-actions';

/** Uploads one photo for a post. Throws an Error with a message for the person. */
export async function uploadBlogPhoto(postId: string, file: File) {
  // Quick checks for a friendly message; the server checks the real file again.
  if (!(PRODUCT_IMAGE_TYPES as readonly string[]).includes(file.type)) throw new Error('Use a JPG, PNG or WebP photo.');
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) throw new Error('The photo is bigger than 10 MB.');
  const start = await startBlogUpload(postId, { size: file.size, type: file.type });
  if (!start.ok) throw new Error(start.error);
  const put = await fetch(start.url, { method: 'PUT', headers: { 'content-type': file.type, 'x-upsert': 'false' }, body: file });
  if (!put.ok) throw new Error('The upload failed. Check your connection and try again.');
  const done = await finishBlogUpload(postId, start.key);
  if (!done.ok) throw new Error(done.error);
  return done;
}
