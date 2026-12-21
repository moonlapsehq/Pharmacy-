import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashMemberPassword, hashToken, newOpaqueToken, normalizePhone, verifyMemberPassword } from './crypto';

test('scrypt password hashing and verification', async () => {
  const hash = await hashMemberPassword('StrongPass!2026');
  assert.match(hash, /^scrypt\$16384\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
  assert.equal(await verifyMemberPassword('StrongPass!2026', hash), true);
  assert.equal(await verifyMemberPassword('WrongPass!2026', hash), false);
  assert.equal(await verifyMemberPassword('StrongPass!2026', 'invalid-hash'), false);
});

test('opaque tokens are 43-char URL-safe strings and hash to SHA-256 hex', () => {
  const t = newOpaqueToken();
  assert.match(t, /^[A-Za-z0-9_-]{43}$/);
  assert.match(hashToken(t), /^[0-9a-f]{64}$/);
  assert.notEqual(newOpaqueToken(), t);
});

test('normalizePhone handles Nepal prefixes, formatting and rejects invalid input', () => {
  assert.equal(normalizePhone('9846012345'), '9846012345');
  assert.equal(normalizePhone('+977 984-6012345'), '9846012345');
  assert.equal(normalizePhone('977-9867887979'), '9867887979');
  assert.equal(normalizePhone('09846012345'), '9846012345');
  assert.equal(normalizePhone('061-460123'), '061460123');
  assert.equal(normalizePhone('12345'), null);
  assert.equal(normalizePhone('abc'), null);
  assert.equal(normalizePhone('1234567890123456'), null);
});
