import { NextResponse } from 'next/server';
import { auth } from '@/features/auth/auth';

// Ends a staff session older than 12 hours (see requireStaff) and clears its cookie.
export async function GET(req: Request) {
  const res = await auth.api.signOut({ headers: req.headers, asResponse: true });
  const out = NextResponse.redirect(new URL('/login?note=expired', req.url));
  for (const cookie of res.headers.getSetCookie()) out.headers.append('set-cookie', cookie);
  return out;
}
