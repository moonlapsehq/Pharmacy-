import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pageWindow, showing } from './pages';

test('page numbers: first, last and two either side of the current one, with gaps', () => {
  assert.deepEqual(pageWindow(1, 1), [1]);
  assert.deepEqual(pageWindow(3, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageWindow(1, 200), [1, 2, 3, '…', 200]);
  assert.deepEqual(pageWindow(50, 200), [1, '…', 48, 49, 50, 51, 52, '…', 200]);
  assert.deepEqual(pageWindow(200, 200), [1, '…', 198, 199, 200]);
  assert.deepEqual(pageWindow(4, 200), [1, 2, 3, 4, 5, 6, '…', 200], 'no gap that hides a single page');
});

test('"Showing 51–100 of 12,345"', () => {
  assert.equal(showing(2, 50, 12345), 'Showing 51–100 of 12,345');
  assert.equal(showing(3, 50, 120), 'Showing 101–120 of 120');
  assert.equal(showing(1, 50, 0), 'Nothing to show');
});
