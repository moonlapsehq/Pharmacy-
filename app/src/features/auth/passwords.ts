import 'server-only';
import { createHash } from 'node:crypto';

export const STAFF_MIN_PASSWORD = 12;

// Have I Been Pwned "range" API: only the first 5 characters of the SHA-1 leave the server.
export async function isBreachedPassword(password: string) {
  const sha1 = createHash('sha1').update(password).digest('hex').toUpperCase();
  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${sha1.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return false;
    const suffix = sha1.slice(5);
    return (await res.text()).split('\n').some((line) => line.startsWith(suffix) && !line.endsWith(':0'));
  } catch {
    return false; // ponytail: fail open if the service is down; the length rule still applies
  }
}
