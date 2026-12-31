import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDateTime, formatRs, nepalToUtc, plural, utcToNepal } from './format';

test('rupees use Indian digit grouping; no price stays null', () => {
  assert.equal(formatRs('1234567'), 'Rs 12,34,567');
  assert.equal(formatRs('12.50'), 'Rs 12.5');
  assert.equal(formatRs(null), null);
});

test('times are shown in Nepal time (UTC+5:45)', () => {
  assert.match(formatDateTime('2026-12-15T18:30:00Z'), /16 Dec 2026, 00:15/);
});

test('plural', () => {
  assert.equal(plural(1, 'product'), '1 product');
  assert.equal(plural(0, 'change'), '0 changes');
});

test('a time typed in the browser is read as Nepal time', () => {
  assert.equal(nepalToUtc('2026-12-20T09:00').toISOString(), '2026-12-20T03:15:00.000Z');
  assert.ok(Number.isNaN(nepalToUtc('not a date').getTime()));
  assert.equal(utcToNepal(nepalToUtc('2026-12-20T09:00')), '2026-12-20T09:00');
});
