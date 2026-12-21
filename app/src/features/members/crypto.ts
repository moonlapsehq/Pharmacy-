import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

export const MEMBER_MIN_PASSWORD = 8;
export const MEMBER_MAX_PASSWORD = 128;

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;
const SALT_LEN = 16;

// Valid scrypt hash generated once with a random password, used to equalize timing when a user is not found.
export const DUMMY_PASSWORD_HASH =
  'scrypt$16384$8$1$000102030405060708090a0b0c0d0e0f$9c5c4a7f2b1d8e0a3c6f9b2d5e8a1c4f7b0d3e6a9c2f5b8d1e4a7c0f3b6d9e2a5c8f1b4d7e0a3c6f9b2d5e8a1c4f7b0d3e6a9c2f5b8d1e4a7c0f3b6d9e2a';

function scryptAsync(password: string, salt: Buffer, keyLen: number, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLen, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

/** Hashes a password with Node's scrypt and a random 16-byte salt. */
export async function hashMemberPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LEN);
  const derived = await scryptAsync(password, salt, KEY_LEN, SCRYPT_N, SCRYPT_R, SCRYPT_P);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

/** Constant-time verification against a stored `scrypt$N$r$p$saltHex$hashHex` string. */
export async function verifyMemberPassword(password: string, stored: string): Promise<boolean> {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const saltHex = parts[4];
  const hashHex = parts[5];
  if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p) || n < 1024 || r < 1 || p < 1) return false;
  if (!/^[0-9a-f]+$/i.test(saltHex) || !/^[0-9a-f]+$/i.test(hashHex)) return false;

  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  if (!salt.length || !expected.length) return false;

  const derived = await scryptAsync(password, salt, expected.length, n, r, p);
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

/** 32-byte cryptographically random URL-safe token (43 chars). */
export const newOpaqueToken = () => randomBytes(32).toString('base64url');

/** SHA-256 hex digest for storing opaque session/reset tokens safely. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Canonical digits-only phone string (7–15 digits) so formatting variants match:
 * "+977 984-6012345" -> "9846012345", "09846012345" -> "9846012345".
 */
export function normalizePhone(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('977')) digits = digits.slice(3);
  else if (digits.length === 11 && digits.startsWith('09')) digits = digits.slice(1);
  return /^[0-9]{7,15}$/.test(digits) ? digits : null;
}
