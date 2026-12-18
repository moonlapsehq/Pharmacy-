import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describe } from './describe';

const row = (r: Partial<Parameters<typeof describe>[0]>) => ({ action: 'UPDATE', tableName: null, before: null, after: null, subjectName: null, ...r });

test('product changes read as sentences and hide internal columns', () => {
  const s = describe(row({ tableName: 'products', before: { name: 'Gauze', price: '700', updated_at: 'a', slug: 'x' }, after: { name: 'Gauze', price: '650', updated_at: 'b', slug: 'y' } }));
  assert.equal(s, 'Changed product "Gauze": price: 700 → 650');
});

test('staff, links and publishing', () => {
  assert.equal(describe(row({ tableName: 'users', action: 'INSERT', after: { role: 'pharmacist' }, subjectName: 'Asha' })), 'Added Asha as pharmacist');
  assert.equal(describe(row({ tableName: 'users', before: { banned: false }, after: { banned: true }, subjectName: 'Asha' })), 'Changed Asha: deactivated: false → true');
  assert.equal(describe(row({ tableName: 'staff_invites', action: 'INSERT', subjectName: 'Asha' })), 'Created an access link for Asha');
  assert.equal(describe(row({ action: 'site.publish' })), 'Published the changes to the website');
});

test('secrets in a row are never shown', () => {
  const s = describe(row({ tableName: 'staff_invites', before: { token_hash: 'aaa' }, after: { token_hash: 'bbb' }, subjectName: 'Asha' }));
  assert.doesNotMatch(s, /aaa|bbb/);
});
