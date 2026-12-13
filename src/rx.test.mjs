import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_RX_BYTES, sanitizeFilename, validateRxFile } from './rx.js';

test('accepts valid JPG, PNG, and PDF files under 10 MB', () => {
  assert.equal(validateRxFile({ name: 'doctor-rx.jpg', type: 'image/jpeg', size: 420_000 }).ok, true);
  assert.equal(validateRxFile({ name: 'scan.PNG', type: 'image/png', size: 1_200_000 }).ok, true);
  assert.equal(validateRxFile({ name: 'discharge.pdf', type: 'application/pdf', size: MAX_RX_BYTES }).ok, true);
});

test('rejects disallowed extensions, mismatched MIME types, empty files, and >10 MB files', () => {
  assert.equal(validateRxFile({ name: 'payload.svg', type: 'image/svg+xml', size: 5000 }).ok, false);
  assert.equal(validateRxFile({ name: 'script.exe', type: 'application/octet-stream', size: 5000 }).ok, false);
  assert.equal(validateRxFile({ name: 'fake.pdf', type: 'image/png', size: 5000 }).ok, false);
  assert.equal(validateRxFile({ name: 'empty.jpg', type: 'image/jpeg', size: 0 }).ok, false);
  assert.equal(validateRxFile({ name: 'huge.pdf', type: 'application/pdf', size: MAX_RX_BYTES + 1 }).ok, false);
});

test('sanitizes paths and unsafe filename characters', () => {
  assert.equal(sanitizeFilename('../../etc/passwd<script>.jpg'), 'passwd_script_.jpg');
});
