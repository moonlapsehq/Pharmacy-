import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allowed, liveState, nextStatus, type PostOp, type PostStatus } from './workflow';
import type { StaffRole } from '@/features/auth/roles';

const ME = 'me';
const who = (role: StaffRole) => ({ role, id: ME });
const post = (status: PostStatus, authorId: string | null = ME) => ({ status, authorId });
const can = (role: StaffRole, op: PostOp, status: PostStatus, authorId: string | null = ME) => allowed(op, who(role), post(status, authorId));

test('anyone edits drafts and posts waiting for review; only pharmacist/owner edit published', () => {
  for (const r of ['staff', 'pharmacist', 'owner'] as const) {
    assert.ok(can(r, 'edit', 'draft', 'someone'), r);
    assert.ok(can(r, 'edit', 'review', 'someone'), r);
  }
  assert.ok(!can('staff', 'edit', 'published'));
  assert.ok(can('pharmacist', 'edit', 'published'));
  assert.ok(can('owner', 'edit', 'published'));
  assert.ok(!can('owner', 'edit', 'trash'));
});

test('send for review: anyone, from draft only', () => {
  assert.ok(can('staff', 'submit', 'draft'));
  assert.ok(!can('staff', 'submit', 'review'));
  assert.ok(!can('owner', 'submit', 'published'));
});

test('publish and unpublish: pharmacist and owner only', () => {
  assert.ok(!can('staff', 'publish', 'draft'));
  assert.ok(!can('staff', 'publish', 'review'));
  assert.ok(can('pharmacist', 'publish', 'review'));
  assert.ok(can('owner', 'publish', 'draft'));
  assert.ok(!can('owner', 'publish', 'trash'));
  assert.ok(can('pharmacist', 'publish', 'published'), 'rescheduling a published post');
  assert.ok(!can('staff', 'unpublish', 'published'));
  assert.ok(can('owner', 'unpublish', 'published'));
  assert.ok(!can('owner', 'unpublish', 'draft'));
});

test('trash: staff only their own draft or review post; pharmacist/owner anything not in trash', () => {
  assert.ok(can('staff', 'trash', 'draft'));
  assert.ok(can('staff', 'trash', 'review'));
  assert.ok(!can('staff', 'trash', 'draft', 'someone'));
  assert.ok(!can('staff', 'trash', 'published'));
  assert.ok(can('pharmacist', 'trash', 'published', 'someone'));
  assert.ok(!can('owner', 'trash', 'trash'));
});

test('restore: pharmacist/owner from trash; delete for good: owner, trash only', () => {
  assert.ok(can('pharmacist', 'restore', 'trash'));
  assert.ok(!can('staff', 'restore', 'trash'));
  assert.ok(!can('owner', 'restore', 'draft'));
  assert.ok(can('owner', 'delete', 'trash'));
  assert.ok(!can('owner', 'delete', 'draft'));
  assert.ok(!can('pharmacist', 'delete', 'trash'));
});

test('where each operation leads', () => {
  assert.equal(nextStatus('submit'), 'review');
  assert.equal(nextStatus('publish'), 'published');
  assert.equal(nextStatus('unpublish'), 'draft');
  assert.equal(nextStatus('trash'), 'trash');
  assert.equal(nextStatus('restore'), 'draft');
  assert.equal(nextStatus('delete'), null);
});

test('a published post with a future time is scheduled', () => {
  const now = new Date('2026-12-20T00:00:00Z');
  assert.equal(liveState({ status: 'published', publishAt: new Date('2026-12-21T00:00:00Z') }, now), 'scheduled');
  assert.equal(liveState({ status: 'published', publishAt: new Date('2026-12-19T00:00:00Z') }, now), 'live');
  assert.equal(liveState({ status: 'review', publishAt: null }, now), 'review');
  assert.equal(liveState({ status: 'trash', publishAt: new Date('2026-12-19T00:00:00Z') }, now), 'trash');
});
