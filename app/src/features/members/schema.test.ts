import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MemberListQuery, memberListHref } from './schema';

test('MemberListQuery applies defaults and sanitizes invalid values', () => {
  const d = MemberListQuery.parse({});
  assert.deepEqual(d, { status: 'all', session: 'all', orders: 'all', sort: 'newest', size: 25, page: 1 });

  const bad = MemberListQuery.parse({ status: 'bogus', session: 'weird', orders: 'invalid', sort: 'nope', size: '999', page: '-2', from: 'not-a-date' });
  assert.equal(bad.status, 'all');
  assert.equal(bad.session, 'all');
  assert.equal(bad.orders, 'all');
  assert.equal(bad.sort, 'newest');
  assert.equal(bad.size, 25);
  assert.equal(bad.page, 1);
  assert.equal(bad.from, undefined);
});

test('MemberListQuery swaps inverted date bounds and memberListHref omits defaults', () => {
  const q = MemberListQuery.parse({ q: '  sita ', status: 'active', session: 'signed-in', orders: 'pending', from: '2026-12-20', to: '2026-12-01', sort: 'name', size: '50', page: '3' });
  assert.equal(q.q, 'sita');
  assert.equal(q.from, '2026-12-01');
  assert.equal(q.to, '2026-12-20');
  assert.equal(
    memberListHref(q),
    '/members?q=sita&status=active&session=signed-in&orders=pending&from=2026-12-01&to=2026-12-20&sort=name&size=50&page=3'
  );
  assert.equal(memberListHref({ status: 'all', session: 'all', orders: 'all', sort: 'newest', size: 25, page: 1 }), '/members');
});
