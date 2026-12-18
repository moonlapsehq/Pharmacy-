'use client';
import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient();

/**
 * A full page load (not router.push) after signing in or out: the layout, the nav and every
 * cached page are rebuilt for the new session, so nothing from the old one stays in memory.
 */
export function reloadAt(path: '/' | '/login') {
  window.location.href = path;
}

export async function signOut() {
  await authClient.signOut();
  reloadAt('/login');
}
