import 'server-only';
import { timingSafeEqual } from 'node:crypto';

/** True when the request carries `Authorization: Bearer <want>` (compared in constant time). */
export function bearerOk(req: Request, want: string | undefined) {
  const got = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  if (!want || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}
