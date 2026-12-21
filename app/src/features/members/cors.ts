import 'server-only';
import { env } from '@/lib/env';

function isLocalUrl(url: string) {
  return url.startsWith('http://localhost') || url.startsWith('http://127.0.0.1');
}

function originOf(url?: string) {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function isAllowedOrigin(origin: string): boolean {
  const fixed = new Set([originOf(env.STOREFRONT_ORIGIN), originOf(env.BETTER_AUTH_URL)].filter(Boolean) as string[]);
  if (fixed.has(origin)) return true;
  if (process.env.NODE_ENV !== 'production' || isLocalUrl(env.BETTER_AUTH_URL)) {
    return /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origin);
  }
  return false;
}

export function corsHeaders(req: Request): Headers {
  const h = new Headers({
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
    Vary: 'Origin',
  });
  const origin = req.headers.get('origin');
  if (origin && isAllowedOrigin(origin)) {
    h.set('Access-Control-Allow-Origin', origin);
    h.set('Access-Control-Allow-Credentials', 'true');
    h.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    h.set('Access-Control-Allow-Headers', 'Content-Type');
  }
  return h;
}

export function preflight(req: Request): Response {
  const origin = req.headers.get('origin');
  if (origin && !isAllowedOrigin(origin)) {
    return new Response(null, { status: 403, headers: { 'Cache-Control': 'no-store', Vary: 'Origin' } });
  }
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

/** CSRF defense for mutating member endpoints: requires an explicitly allowed Origin header. */
export function assertAllowedOrigin(req: Request): Response | null {
  const origin = req.headers.get('origin');
  if (!origin || !isAllowedOrigin(origin)) {
    return Response.json({ error: 'This address is not allowed.' }, { status: 403, headers: corsHeaders(req) });
  }
  return null;
}

export function jsonWithCors(req: Request, body: unknown, init?: { status?: number; setCookie?: string | null }): Response {
  const headers = corsHeaders(req);
  if (init?.setCookie) headers.append('Set-Cookie', init.setCookie);
  return Response.json(body, { status: init?.status ?? 200, headers });
}
