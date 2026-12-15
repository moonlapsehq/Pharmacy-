import 'server-only';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { auth } from '@/lib/auth';
import { can, isStaffRole, type Permission, type StaffRole } from '@/lib/roles';

// Staff must sign in again after 12 hours, even though customer sessions last a week.
const STAFF_SESSION_MAX_MS = 12 * 60 * 60 * 1000;

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export async function clientIp() {
  return (await headers()).get('x-real-ip');
}

export type Staff = { id: string; name: string; email: string; role: StaffRole; ip: string | null };

/**
 * The one gate for every dashboard page, server action and route handler.
 * Checks: signed in, not deactivated, a staff role, session younger than 12 h,
 * 2FA turned on, and the permission asked for. Never rely on the layout or proxy for this.
 */
export async function requireStaff(permission: Permission = 'dashboard.view', opts: { allowWithout2fa?: boolean } = {}): Promise<Staff> {
  const s = await getSession();
  if (!s) redirect('/login');
  const user = s.user as typeof s.user & { role?: string; banned?: boolean; twoFactorEnabled?: boolean };
  if (user.banned || !isStaffRole(user.role)) redirect('/no-access');
  if (Date.now() - new Date(s.session.createdAt).getTime() > STAFF_SESSION_MAX_MS) redirect('/session-expired');
  if (!user.twoFactorEnabled && !opts.allowWithout2fa) redirect('/setup-2fa');
  if (!can(user.role, permission)) notFound(); // don't reveal that the page exists
  return { id: user.id, name: user.name, email: user.email, role: user.role, ip: await clientIp() };
}
