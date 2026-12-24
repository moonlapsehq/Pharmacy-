import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateRxRef } from './orders';
import { RX_REF_RE, RX_STATUS_LABEL, RX_STATUSES, cleanFileName } from './prescriptions';

test('prescription references look like RX-YYYYMMDD-CODE', () => {
  const ref = generateRxRef(new Date(2026, 11, 24));
  assert.match(ref, RX_REF_RE);
  assert.ok(ref.startsWith('RX-20261224-'));
});

test('every status has a label', () => {
  for (const s of RX_STATUSES) assert.ok(RX_STATUS_LABEL[s]);
});

test('file names lose folders and odd characters', () => {
  assert.equal(cleanFileName('C:\\Users\\me\\Rx scan (1).jpg'), 'Rx scan _1_.jpg');
  assert.equal(cleanFileName('../../etc/passwd'), 'passwd');
  assert.equal(cleanFileName(''), 'prescription');
  assert.ok(cleanFileName('a'.repeat(300) + '.pdf').length <= 160);
});
