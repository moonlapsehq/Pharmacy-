import { NextResponse, type NextRequest } from 'next/server';

// Security headers + a per-request nonce so only our own scripts run.
// Not an auth check: every page and action calls requireStaff() itself.
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  const storage = new URL(process.env.SUPABASE_URL!).origin; // product photos + direct uploads
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'", // UI library sets inline style attributes; no user HTML is ever rendered
    `img-src 'self' blob: data: ${storage}`,
    "font-src 'self'",
    `connect-src 'self' ${storage}`,
    'frame-src https://www.youtube-nocookie.com', // YouTube videos in blog posts (privacy-mode player only)
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(process.env.BETTER_AUTH_URL?.startsWith('https://') ? ['upgrade-insecure-requests'] : []),
  ].join('; ');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set('Content-Security-Policy', csp);
  return res;
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico|logo.webp).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
