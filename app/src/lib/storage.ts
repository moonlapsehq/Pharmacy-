import 'server-only';
import { env } from '@/lib/env';

// Supabase Storage over plain HTTP, server side only (the secret key never reaches a browser).
const base = `${env.SUPABASE_URL}/storage/v1`;
const auth = { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}` };
export type Bucket = 'jaimini-incoming' | 'jaimini-products' | 'jaimini-rx';

async function ok(res: Response, what: string) {
  if (!res.ok) throw new Error(`storage ${what} failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res;
}

/** One-time URL the browser can PUT a single file to (valid 2 hours, can't overwrite). */
export async function signedUploadUrl(bucket: Bucket, path: string) {
  const res = await ok(await fetch(`${base}/object/upload/sign/${bucket}/${path}`, { method: 'POST', headers: auth }), 'sign');
  const { url } = (await res.json()) as { url: string };
  return `${base}${url}`;
}

export async function download(bucket: Bucket, path: string, maxBytes: number) {
  const res = await ok(await fetch(`${base}/object/${bucket}/${path}`, { headers: auth, cache: 'no-store' }), 'download');
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > maxBytes) throw new TooLarge();
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new TooLarge();
  return buf;
}

export async function upload(bucket: Bucket, path: string, body: Buffer, contentType: string) {
  await ok(
    await fetch(`${base}/object/${bucket}/${path}`, {
      method: 'POST',
      headers: { ...auth, 'content-type': contentType, 'cache-control': 'max-age=31536000', 'x-upsert': 'false' },
      body: new Uint8Array(body),
    }),
    'upload'
  );
}

export async function remove(bucket: Bucket, paths: string[]) {
  if (!paths.length) return;
  await ok(
    await fetch(`${base}/object/${bucket}`, { method: 'DELETE', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ prefixes: paths }) }),
    'delete'
  );
}

/** Names of the files directly inside a folder (up to 1000). */
export async function list(bucket: Bucket, folder: string) {
  const res = await ok(
    await fetch(`${base}/object/list/${bucket}`, {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ prefix: folder, limit: 1000 }),
      cache: 'no-store',
    }),
    'list'
  );
  return ((await res.json()) as { name: string }[]).map((f) => `${folder}/${f.name}`);
}

/** Links that open private files for a short time (default 10 minutes), keyed by path. */
export async function signedDownloadUrls(bucket: Bucket, paths: string[], expiresIn = 600) {
  if (!paths.length) return new Map<string, string>();
  const res = await ok(
    await fetch(`${base}/object/sign/${bucket}`, {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ expiresIn, paths }),
      cache: 'no-store',
    }),
    'sign download'
  );
  const rows = (await res.json()) as { path: string | null; signedURL: string | null }[];
  return new Map(rows.filter((r) => r.path && r.signedURL).map((r) => [r.path!, `${base}${r.signedURL}`]));
}

export class TooLarge extends Error {}

export const storageOrigin = new URL(env.SUPABASE_URL).origin;
